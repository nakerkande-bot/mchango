import { randomInt, randomUUID } from 'node:crypto';
import { TestApi, type TestSession } from './helpers.js';
import { auth, day, type Tontine, Tontines } from './tontines.js';

// Tontines connectées (spec/reseau.md). Deux tontines payées par test : plus long que les 5 s habituelles.
describe('Tontines connectées (e2e)', { timeout: 30_000 }, () => {
  let api: TestApi;
  let t: Tontines;

  beforeAll(async () => {
    api = await TestApi.start();
    t = new Tontines(api);
  });
  afterAll(async () => {
    await api.close();
  });

  const get = async (who: TestSession, path: string, status = 200) => (await api.http().get(path).set(auth(who)).expect(status)).body;
  const post = async (who: TestSession, path: string, body: object, status: number) =>
    (await api.http().post(path).set(auth(who)).send(body).expect(status)).body;
  const visible = (who: TestSession, groupId: string, value: boolean, status = 200) =>
    api.http().put(`/groups/${groupId}/network/visibility`).set(auth(who)).send({ visible: value }).expect(status);
  const link = (who: TestSession, id: string, decision: string, status = 200) =>
    post(who, `/network/links/${id}/decision`, { decision }, status);

  /** Tontine crédible : 4 membres, tour 1 payé à temps (3 cotisations, score 100). */
  async function credible(name: string) {
    const people: TestSession[] = [];
    for (const who of ['Président', 'Jean', 'Neema', 'Kabila']) people.push(await t.signUp(`${who} ${name}`));
    const tontine = await t.started(people, { name });
    await t.payTurn(tontine, 1);
    return { ...tontine, president: people[0], member: people[1] };
  }
  type Credible = Awaited<ReturnType<typeof credible>>;

  async function connected(a: Credible, b: Credible): Promise<string> {
    await visible(a.president, a.groupId, true);
    await visible(b.president, b.groupId, true);
    const { linkId } = await post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, 201);
    await link(b.president, linkId, 'accept');
    return linkId;
  }

  it('se trouver : seulement les tontines crédibles et visibles, sans nom ni numéro', async () => {
    const [a, b] = [await credible('Alpha'), await credible('Bravo')];
    const young = await t.started([await t.signUp('Mama Zawadi'), await t.signUp('Papa Jean')], { name: 'Jeune' });

    // Pas crédible, pas président, pas membre
    await visible(young.members[0].session, young.groupId, true, 409);
    await visible(a.member, a.groupId, true, 403);
    await visible(b.president, a.groupId, true, 404);
    await get(b.president, `/groups/${a.groupId}/network`, 404);

    // Il faut accepter d'être vu pour voir les autres
    await get(a.president, `/groups/${a.groupId}/network/tontines`, 409);
    await visible(a.president, a.groupId, true);
    const list = async () => (await get(a.president, `/groups/${a.groupId}/network/tontines`)) as { id: string }[];
    expect((await list()).map((x) => x.id)).not.toContain(b.groupId);
    await visible(b.president, b.groupId, true);
    expect((await list()).find((x) => x.id === b.groupId)).toEqual({
      id: b.groupId, name: 'Bravo', memberCount: 4, score: 100, level: 'excellent',
    });
    await get(a.member, `/groups/${a.groupId}/network/tontines`, 403);

    // Score tombé sous 75 : plus dans la liste, plus de demande possible
    await t.moveTurn(b.groupId, 2, day(-2));
    expect((await list()).map((x) => x.id)).not.toContain(b.groupId);
    await post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, 409);
    await visible(b.president, b.groupId, false);
  });

  it('se connecter : l’autre président accepte ; les numéros entre présidents seulement', async () => {
    const [a, b] = [await credible('Alpha'), await credible('Bravo')];
    await visible(a.president, a.groupId, true);
    await post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, 404); // pas visible
    await visible(b.president, b.groupId, true);
    await post(a.member, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, 403);
    await post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: a.groupId }, 404);
    const { linkId } = await post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, 201);
    await post(b.president, `/groups/${b.groupId}/network/links`, { tontineId: a.groupId }, 409); // déjà une demande

    // En attente : aucun nom de personne, et les membres ne voient pas la demande
    const pending = await get(b.president, `/groups/${b.groupId}/network`);
    expect(pending.incoming).toEqual([{ linkId, name: 'Alpha', memberCount: 4, score: 100, level: 'excellent' }]);
    expect((await get(b.member, `/groups/${b.groupId}/network`)).incoming).toEqual([]);

    await link(a.president, linkId, 'accept', 409); // on n'accepte pas sa propre demande
    await link(b.member, linkId, 'accept', 404);
    await link(b.president, linkId, 'accept');
    await link(b.president, linkId, 'decline', 409);

    const mine = (await get(a.president, `/groups/${a.groupId}/network`)).connected[0];
    expect(mine).toMatchObject({ name: 'Bravo', president: { fullName: 'Président Bravo' } });
    expect(mine.president.phone).toMatch(/^\+243/);
    const seenByMember = (await get(a.member, `/groups/${a.groupId}/network`)).connected[0];
    expect(seenByMember).toMatchObject({ name: 'Bravo', score: 100, president: null });

    // Au journal des deux tontines
    for (const [who, id, name] of [[a.member, a.groupId, 'Bravo'], [b.member, b.groupId, 'Alpha']] as const) {
      const { events } = await get(who, `/groups/${id}/history`);
      const accepted = events.find((e: { action: string }) => e.action === 'network.link_accepted');
      expect(JSON.stringify(accepted)).toContain(name);
    }

    await link(a.president, linkId, 'end');
    expect((await get(b.president, `/groups/${b.groupId}/network`)).connected).toEqual([]);
  });

  it('refuser : pas de nouvelle demande pendant 30 jours ; annuler sa demande', async () => {
    const [a, b] = [await credible('Alpha'), await credible('Bravo')];
    await visible(a.president, a.groupId, true);
    await visible(b.president, b.groupId, true);
    const ask = (status = 201) => post(a.president, `/groups/${a.groupId}/network/links`, { tontineId: b.groupId }, status);
    await link(a.president, (await ask()).linkId, 'cancel');
    await link(b.president, (await ask()).linkId, 'decline');
    expect((await ask(409)).message).toContain('30 jours');
  });

  it('acheter ensemble : l’offre passe par le président, et les commandes comptent pour le même palier', async () => {
    const [a, b] = [await credible('Alpha'), await credible('Bravo')];
    const linkId = await connected(a, b);
    const offerId = await openOffer();
    await post(a.president, `/network/links/${linkId}/offers`, { offerId }, 409); // pas encore proposée chez soi
    await post(a.president, `/offers/${offerId}/shares`, { channel: 'group', groupId: a.groupId }, 201);
    await post(a.member, `/network/links/${linkId}/offers`, { offerId }, 404);
    await post(a.president, `/network/links/${linkId}/offers`, { offerId }, 201);
    await post(a.president, `/network/links/${linkId}/offers`, { offerId }, 409);

    const received = async () => (await get(b.president, `/groups/${b.groupId}/network`)).offers;
    expect(await received()).toEqual([expect.objectContaining({ offerId, title: 'Farine', tontine: 'Alpha' })]);
    expect((await get(b.member, `/groups/${b.groupId}/network`)).offers).toEqual([]);
    expect((await get(a.president, `/groups/${a.groupId}/network`)).offers).toEqual([]);

    await post(b.president, `/offers/${offerId}/shares`, { channel: 'group', groupId: b.groupId }, 201);
    expect(await received()).toEqual([]);
    for (const who of [a.member, b.member]) {
      await post(who, `/offers/${offerId}/orders`, { quantity: 2, pickupName: 'Retrait', offlineId: randomUUID() }, 201);
    }
    const [proposal] = await get(b.member, `/groups/${b.groupId}/proposals`);
    expect(proposal).toMatchObject({ confirmedMembers: 1, confirmedUnits: 4 });

    // « Non merci »
    const other = await openOffer();
    await post(a.president, `/offers/${other}/shares`, { channel: 'group', groupId: a.groupId }, 201);
    const { id } = await post(a.president, `/network/links/${linkId}/offers`, { offerId: other }, 201);
    await post(a.president, `/network/offers/${id}/dismiss`, {}, 404);
    await post(b.president, `/network/offers/${id}/dismiss`, {}, 200);
    expect(await received()).toEqual([]);
  });

  it('recommander : le membre accepte d’abord, puis le président, puis il rejoint lui-même', async () => {
    const [a, b] = [await credible('Alpha'), await credible('Bravo')];
    const linkId = await connected(a, b);
    const [, jean, neema] = a.members;
    const recommend = (membershipId: string, status = 201) =>
      post(a.president, `/network/links/${linkId}/recommendations`, { membershipId }, status);
    expect((await recommend(jean.id, 409)).message).toContain('place libre'); // déjà démarrée

    const next = await relaunch(b);
    // La tontine relancée garde son score et sa connexion
    const after = await get(b.president, `/groups/${next}/network`);
    expect(after).toMatchObject({ credible: true, visible: true, score: 100, connected: [{ linkId, name: 'Alpha' }] });
    expect((await get(a.president, `/groups/${a.groupId}/network`)).connected[0].freeSeats).toBeGreaterThan(0);

    await recommend(a.members[0].id, 404); // soi-même
    await recommend(b.members[1].id, 404); // pas un membre de ma tontine
    const { id } = await recommend(jean.id);
    await recommend(jean.id, 409);
    const decide = (who: TestSession, decision: string, status = 200, which = id) =>
      post(who, `/network/recommendations/${which}/decision`, { decision }, status);

    // Avant son accord, l'autre président ne voit rien
    expect((await get(b.president, `/groups/${next}/network`)).recommendations).toEqual([]);
    await decide(b.president, 'approve', 404);
    await decide(neema.session, 'agree', 404);
    await decide(jean.session, 'join', 409);
    expect(await get(jean.session, '/me/recommendations')).toEqual([
      expect.objectContaining({ id, status: 'proposed', tontine: 'Bravo', fromTontine: 'Alpha', recommendedBy: 'Président Alpha', contributionAmountMinor: 20000 }),
    ]);
    await decide(jean.session, 'agree');
    expect((await get(b.president, `/groups/${next}/network`)).recommendations).toEqual([
      { id, fullName: 'Jean Alpha', tontine: 'Alpha', score: null, level: null },
    ]);
    expect((await get(b.member, `/groups/${next}/network`)).recommendations).toEqual([]);
    await decide(jean.session, 'approve', 409); // il ne s'accepte pas lui-même
    await decide(b.president, 'approve');
    expect((await get(b.president, `/groups/${next}`)).memberCount).toBe(4);
    await decide(jean.session, 'join');
    await decide(jean.session, 'decline', 409);
    expect((await get(jean.session, `/groups/${next}`)).memberCount).toBe(5);

    // Un refus ne dit pas qui a refusé, et ne se redemande pas
    const second = (await recommend(neema.id)).id as string;
    await decide(neema.session, 'decline', 200, second);
    expect((await get(a.president, `/groups/${a.groupId}/network`)).sentRecommendations).toEqual([
      expect.objectContaining({ fullName: 'Neema Alpha', status: 'declined' }),
      expect.objectContaining({ fullName: 'Jean Alpha', status: 'joined' }),
    ]);
    await recommend(neema.id, 409);
    const { events } = await get(a.member, `/groups/${a.groupId}/history`);
    expect(events.some((e: { action: string }) => e.action.startsWith('network.recommendation'))).toBe(false);
  });

  /** Termine la tontine et la relance ; renvoie le nouveau cycle, en préparation. */
  async function relaunch(b: Credible & Tontine): Promise<string> {
    for (const turn of [2, 3, 4]) await t.payTurn(b, turn);
    return (await post(b.president, `/groups/${b.groupId}/relaunch`, { startDate: day(3) }, 201)).id;
  }

  /** Offre ouverte d'une boutique posée directement en base, comme le ferait l'équipe. */
  async function openOffer(): Promise<string> {
    const owner = await t.signUp('Papa Nyota');
    const [zone, shop] = [randomUUID(), randomUUID()];
    await api.db.transaction({ type: 'system' }, async (q) => {
      await q.query(`INSERT INTO pickup_zones (id, city, commune) VALUES ($1, 'Kinshasa', $2)`, [zone, `Matete ${zone.slice(0, 8)}`]);
      await q.query(
        `INSERT INTO merchants (id, name, zone_id, address, phone, status) VALUES ($1, 'Boutique Nyota', $2, 'Av. Kinzazi 12', $3, 'active')`,
        [shop, zone, `+2438${randomInt(10_000_000, 99_999_999)}`],
      );
      await q.query(`INSERT INTO merchant_members (merchant_id, user_id, role) VALUES ($1, $2, 'owner')`, [shop, owner.userId]);
    });
    const offer = {
      title: 'Farine', unitLabel: 'sac', regularPriceMinor: 60000, endsAt: new Date(Date.now() + 86_400_000).toISOString(),
      pickupWindowHours: 72, tiers: [{ minQuantity: 5, unitPriceMinor: 57000 }],
    };
    const created = await post(owner, `/merchants/${shop}/offers`, offer, 201);
    await post(owner, `/merchants/${shop}/offers/${created.id}/publish`, {}, 200);
    return created.id;
  }
});
