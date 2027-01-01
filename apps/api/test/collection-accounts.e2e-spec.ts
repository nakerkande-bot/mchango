import { RemindersService } from '../src/reminders/reminders.service.js';
import { TestApi } from './helpers.js';
import { account, CollectorTontines } from './president-collector.js';
import type { Member, Tontine } from './tontines.js';

// Numéro de collecte perdu, puis remplacé avec l'accord de la majorité (spec/president-collecteur.md)
describe('Numéro de collecte perdu (e2e)', { timeout: 60_000 }, () => {
  let api: TestApi;
  let c: CollectorTontines;

  beforeAll(async () => {
    api = await TestApi.start();
    c = new CollectorTontines(api);
  });
  afterAll(async () => {
    await api.close();
  });

  const group = (t: Tontine, who: Member) => c.get(who.session, `/groups/${t.groupId}`);
  const lose = (t: Tontine, who: Member, id: string, status = 200) => c.post(who.session, `/groups/${t.groupId}/collection-accounts/${id}/lost`, {}, status);
  const propose = (t: Tontine, who: Member, body: object, status = 201) => c.post(who.session, `/groups/${t.groupId}/collection-account-proposals`, body, status);
  const vote = (id: string, who: Member, decision: string, status = 200) => c.post(who.session, `/collection-account-proposals/${id}/decisions`, { decision }, status);

  it('retiré tout de suite, par le président seulement ; le deuxième numéro continue', async () => {
    const t = await c.started(3, [account('mpesa'), account('airtel')]);
    const [joseph, , paul] = t.members;
    const accounts = (await group(t, paul)).collectionAccounts as { id: string; operator: string; phone: string }[];
    const mpesa = accounts.find((a) => a.operator === 'mpesa')!;
    await lose(t, paul, mpesa.id, 403);
    await lose(t, joseph, t.groupId, 404);
    await lose(t, joseph, mpesa.id);
    await lose(t, joseph, mpesa.id, 409);

    const after = await group(t, paul);
    expect(after.collectionAccounts.map((a: { operator: string }) => a.operator)).toEqual(['airtel']);
    expect(after.lostCollectionAccounts).toMatchObject([{ operator: 'mpesa', phone: expect.stringContaining('*****') }]);
    await c.pay(t, 1, paul, { method: 'mpesa', collectionAccountId: mpesa.id }, 409);
    await c.pay(t, 1, paul); // sur l'autre
    // Même en passant à côté de l'API
    await expect(
      c.sql(
        `INSERT INTO contributions (cycle_id, group_id, payer_membership_id, receiver_membership_id, amount_minor, method, tx_reference, offline_id, collection_account_id)
         SELECT c.id, c.group_id, $2, $3, 20000, 'mpesa', 'VOLEUR0001', gen_random_uuid(), $4 FROM cycles c WHERE c.group_id = $1 AND c.cycle_number = 1`,
        [t.groupId, t.members[1].id, joseph.id, mpesa.id],
      ),
    ).rejects.toThrow('ne reçoit pas de paiement');
  });

  it('5 membres : 2 accords sur 4 ne suffisent pas, le 3e met le numéro en service', async () => {
    const t = await c.started(5);
    const [joseph, marie, paul, aline, sarah] = t.members;
    const [first] = (await group(t, joseph)).collectionAccounts;
    const next = account('orange', 'Joseph Nouveau');
    await propose(t, joseph, next, 409); // rien n'est perdu
    await lose(t, joseph, first.id);
    await propose(t, marie, next, 403);
    await propose(t, joseph, { ...next, phone: first.phone }, 409); // le numéro perdu ne revient pas
    await propose(t, joseph, { ...next, phone: 'abc' }, 400);
    const p = await propose(t, joseph, next);
    expect(p).toMatchObject({ needed: 3, voters: 4, accepted: 0, status: 'pending', myDecision: null });
    await propose(t, joseph, account('airtel'), 409); // une à la fois

    await vote(p.id, joseph, 'accept', 403);
    const [stranger] = await c.people(1);
    await c.post(stranger, `/collection-account-proposals/${p.id}/decisions`, { decision: 'accept' }, 404);
    await vote(p.id, marie, 'accept');
    await vote(p.id, marie, 'accept', 409);
    await vote(p.id, marie, 'refuse', 409);
    expect(await vote(p.id, paul, 'accept')).toMatchObject({ accepted: 2, status: 'pending' });
    expect((await group(t, aline)).collectionAccounts).toEqual([]);
    expect((await group(t, aline)).collectionProposal).toMatchObject({ id: p.id, phone: next.phone, accepted: 2, myDecision: null });
    // La moitié n'est pas la majorité, la base le vérifie aussi
    await expect(
      c.sql(`UPDATE collection_account_proposals SET status = 'accepted', decided_at = now() WHERE id = $1`, [p.id]),
    ).rejects.toThrow('plus de la moitié');
    await expect(
      c.sql('INSERT INTO collection_account_votes (proposal_id, group_id, membership_id, accepted) VALUES ($1, $2, $3, true)', [p.id, t.groupId, joseph.id]),
    ).rejects.toThrow('ne vote pas');

    expect(await vote(p.id, aline, 'accept')).toMatchObject({ accepted: 3, status: 'accepted' });
    await vote(p.id, sarah, 'accept', 409);
    expect((await group(t, marie)).collectionAccounts).toMatchObject([{ operator: 'orange', phone: next.phone, acceptedByMe: true }]);
    expect((await group(t, sarah)).collectionAccounts[0].acceptedByMe).toBe(false);
    await c.confirm(await c.pay(t, 1, sarah), joseph);
    expect((await group(t, joseph)).collectionNumbersMissing).toBe(0);
    await propose(t, joseph, account('airtel'), 409); // une perte, un remplacement

    const history = JSON.stringify(await c.get(sarah.session, `/groups/${t.groupId}/history`));
    for (const action of ['collection_accounts.update', 'collection_account_proposals.insert', 'collection_account_votes.insert']) expect(history).toContain(action);
    expect(history).not.toContain(next.phone);
    expect(history).not.toContain(first.phone);
  });

  it('majorité impossible : la proposition est annulée, le président peut en faire une autre', async () => {
    const t = await c.started(4);
    const [joseph, marie, paul, aline] = t.members;
    await lose(t, joseph, (await group(t, joseph)).collectionAccounts[0].id);
    // Pas de numéro du tout : on peut payer en espèces
    await c.pay(t, 1, aline, { method: 'cash', txReference: undefined, collectionAccountId: undefined, witnessMembershipId: paul.id });
    const p = await propose(t, joseph, account('airtel'));
    expect(await vote(p.id, marie, 'refuse')).toMatchObject({ status: 'pending', refused: 1 });
    expect(await vote(p.id, paul, 'refuse')).toMatchObject({ status: 'cancelled', refused: 2 });
    await vote(p.id, aline, 'accept', 409);
    expect(await group(t, aline)).toMatchObject({ collectionAccounts: [], collectionProposal: null, collectionNumbersMissing: 1 });
    await propose(t, joseph, account('airtel'));
  });

  it('avant le démarrage ou en paiement direct : rien à déclarer perdu', async () => {
    const people = await c.people(2);
    const direct = await c.t.started(people);
    await lose(direct, direct.members[0], direct.groupId, 409);
    const body = { name: 'Essai', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10), payoutMode: 'president', collectionAccounts: [account()] };
    const draft = await c.post(people[0], '/groups', body, 201);
    await c.post(people[0], `/groups/${draft.id}/collection-accounts/${draft.collectionAccounts[0].id}/lost`, {}, 409);
    await c.post(people[0], `/groups/${draft.id}/collection-account-proposals`, account('airtel'), 409);
  });

  it("rappel SMS : le président et son numéro, jamais celui du bénéficiaire ; le président n'en reçoit pas pour sa part", async () => {
    const t = await c.started(3);
    const [joseph, marie, paul] = t.members;
    await c.payTurn(t, 1);
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lubumbashi' });
    await c.t.moveTurn(t.groupId, 2, day.format(new Date(Date.now() + 86_400_000)));
    const [{ phone }] = (await group(t, paul)).collectionAccounts;
    const numbers = await api.db.query<{ id: string; phone: string }>('SELECT id, phone FROM users WHERE id = ANY($1::uuid[])', [[joseph, marie, paul].map((m) => m.session.userId)]);
    const of = (m: Member) => numbers.rows.find((r) => r.id === m.session.userId)!.phone;
    const before = api.sms.sent.length;
    await api.app.get(RemindersService).runOnce(new Date(`${day.format(new Date())}T10:00:00+02:00`));
    const sent = api.sms.sent.slice(before).filter((m) => [of(joseph), of(marie), of(paul)].includes(m.phone));
    expect(sent.map((m) => m.phone)).toEqual([of(paul)]);
    expect(sent[0].message).toContain(`Joseph (${phone})`);
    expect(sent[0].message).not.toContain(of(marie));
  });
});
