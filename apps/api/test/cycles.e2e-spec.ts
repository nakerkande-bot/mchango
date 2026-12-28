import { randomUUID } from 'node:crypto';
import { drawTurnOrder } from '../src/groups/draw.js';
import { TestApi, type TestSession } from './helpers.js';

const AMOUNT = 20000;

function inDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

interface Member {
  session: TestSession;
  membershipId: string;
  name: string;
}

describe('Tours, cycles et cotisations (e2e)', () => {
  let api: TestApi;

  beforeAll(async () => {
    api = await TestApi.start();
  });

  afterAll(async () => {
    await api.close();
  });

  const auth = (s: TestSession) => ({ Authorization: `Bearer ${s.accessToken}` });
  const http = () => api.http();

  /** Groupe en brouillon avec un président et n - 1 membres ayant rejoint par code. */
  async function draftGroup(n: number, overrides: object = {}) {
    const names = ['Mama Furaha', 'Papa Jean', 'Mama Neema', 'Papa Kabila', 'Mama Zawadi'];
    const sessions: TestSession[] = [];
    for (let i = 0; i < n; i++) sessions.push((await api.signUp(undefined, undefined, names[i])).session);
    const president = sessions[0];
    const group = (
      await http()
        .post('/groups')
        .set(auth(president))
        .send({
          name: 'Likelemba Kenya',
          currency: 'CDF',
          contributionAmountMinor: AMOUNT,
          frequency: 'weekly',
          startDate: inDays(1),
          ...overrides,
        })
        .expect(201)
    ).body as { id: string };
    const { code } = (await http().post(`/groups/${group.id}/invitations`).set(auth(president)).send({}).expect(201))
      .body as { code: string };
    for (const s of sessions.slice(1)) {
      await http().post('/groups/join').set(auth(s)).send({ code, acceptRules: true }).expect(200);
    }
    const detail = await http().get(`/groups/${group.id}`).set(auth(president)).expect(200);
    const members: Member[] = sessions.map((session, i) => ({
      session,
      name: names[i],
      membershipId: detail.body.members.find((m: { userId: string }) => m.userId === session.userId)
        .membershipId,
    }));
    return { groupId: group.id, code, members, president: members[0] };
  }

  /** Groupe démarré, ordre des tours = ordre des membres (le président reçoit au tour 1). */
  async function startedGroup(n: number, overrides: object = {}) {
    const g = await draftGroup(n, overrides);
    await http()
      .put(`/groups/${g.groupId}/turn-order`)
      .set(auth(g.president.session))
      .send({ membershipIds: g.members.map((m) => m.membershipId) })
      .expect(200);
    await api.signTerms(g.groupId, g.members.map((m) => m.session));
    await http().post(`/groups/${g.groupId}/start`).set(auth(g.president.session)).expect(200);
    return g;
  }

  const declare = (groupId: string, cycle: number, payer: Member, body: object) =>
    http()
      .post(`/groups/${groupId}/cycles/${cycle}/contributions`)
      .set(auth(payer.session))
      .send({ amountMinor: AMOUNT, offlineId: randomUUID(), ...body });

  const decide = (contributionId: string, who: Member, decision: string, note?: string) =>
    http().post(`/contributions/${contributionId}/decisions`).set(auth(who.session)).send({ decision, note });

  /** Tour 1 payé et confirmé : le tour 2 commence. */
  async function finishTurn1(g: { groupId: string; members: Member[] }) {
    for (const payer of g.members.slice(1)) {
      const d = await declare(g.groupId, 1, payer, { method: 'mpesa', txReference: txRef() }).expect(201);
      await decide(d.body.id, g.members[0], 'confirm').expect(200);
    }
  }

  let txCounter = 0;
  const txRef = () => `MP${Date.now()}${txCounter++}`;

  describe('ordre des tours', () => {
    it('ordre choisi par le président', async () => {
      const g = await draftGroup(3);
      const order = [g.members[2], g.members[0], g.members[1]].map((m) => m.membershipId);
      const res = await http()
        .put(`/groups/${g.groupId}/turn-order`)
        .set(auth(g.president.session))
        .send({ membershipIds: order })
        .expect(200);
      expect(res.body.mode).toBe('chosen');
      expect(res.body.order.map((o: { membershipId: string }) => o.membershipId)).toEqual(order);

      const detail = await http().get(`/groups/${g.groupId}`).set(auth(g.members[1].session)).expect(200);
      expect(detail.body.turnOrderMode).toBe('chosen');
      expect(detail.body.members.map((m: { turnOrder: number }) => m.turnOrder)).toEqual([1, 2, 3]);
    });

    it('refuse une liste incomplète, et un non-président', async () => {
      const g = await draftGroup(3);
      const ids = g.members.map((m) => m.membershipId);
      const put = (who: Member, membershipIds: string[]) =>
        http().put(`/groups/${g.groupId}/turn-order`).set(auth(who.session)).send({ membershipIds });
      await put(g.president, ids.slice(0, 2)).expect(400);
      await put(g.president, [ids[0], ids[0], ids[1]]).expect(400);
      await put(g.members[1], ids).expect(403);
    });

    it('tirage vérifiable : chacun recalcule le même ordre avec la graine publiée', async () => {
      const g = await draftGroup(4);
      const res = await http().post(`/groups/${g.groupId}/turn-order/draw`).set(auth(g.president.session)).expect(200);
      expect(res.body.seed).toMatch(/^[0-9a-f]{64}$/);
      const recomputed = drawTurnOrder(
        g.members.map((m) => m.membershipId),
        res.body.seed,
      );
      expect(res.body.order.map((o: { membershipId: string }) => o.membershipId)).toEqual(recomputed);

      const detail = await http().get(`/groups/${g.groupId}`).set(auth(g.members[3].session)).expect(200);
      expect(detail.body.drawSeed).toBe(res.body.seed);
    });

    it('pas de second tirage avec les mêmes membres, même en passant par un ordre choisi', async () => {
      const g = await draftGroup(3);
      const draw = () => http().post(`/groups/${g.groupId}/turn-order/draw`).set(auth(g.president.session));
      const first = await draw().expect(200);
      await draw().expect(409);

      await http()
        .put(`/groups/${g.groupId}/turn-order`)
        .set(auth(g.president.session))
        .send({ membershipIds: g.members.map((m) => m.membershipId) })
        .expect(200);
      await draw().expect(409);
      // Le tirage remplacé reste visible
      const detail = await http().get(`/groups/${g.groupId}`).set(auth(g.members[1].session)).expect(200);
      expect(detail.body).toMatchObject({ turnOrderMode: 'chosen', drawSeed: first.body.seed });

      // Un nouveau membre change la liste : nouveau tirage possible
      const newcomer = (await api.signUp()).session;
      await http().post('/groups/join').set(auth(newcomer)).send({ code: g.code, acceptRules: true }).expect(200);
      await draw().expect(200);
    });
  });

  describe('signature du règlement', () => {
    const order = (g: Awaited<ReturnType<typeof draftGroup>>, ms: Member[]) =>
      http().put(`/groups/${g.groupId}/turn-order`).set(auth(g.president.session)).send({ membershipIds: ms.map((m) => m.membershipId) });
    const terms = async (g: Awaited<ReturnType<typeof draftGroup>>, who: Member) =>
      (await http().get(`/groups/${g.groupId}`).set(auth(who.session)).expect(200)).body.terms;
    const sign = (g: Awaited<ReturnType<typeof draftGroup>>, who: Member, termsHash: string) =>
      http().post(`/groups/${g.groupId}/sign`).set(auth(who.session)).send({ termsHash });

    it("rien à signer tant que l'ordre des tours n'est pas fixé", async () => {
      const g = await draftGroup(2);
      const t = await terms(g, g.president);
      expect(t).toMatchObject({ ready: false, allSigned: false });
      await sign(g, g.president, t.hash).expect(409);
    });

    it('démarrage refusé tant que tous n\'ont pas signé ; chacun voit qui a signé', async () => {
      const g = await draftGroup(3);
      await order(g, g.members).expect(200);
      const t = await terms(g, g.members[1]);
      expect(t).toMatchObject({ ready: true, signedBy: [], allSigned: false });
      await sign(g, g.president, t.hash).expect(200);
      await sign(g, g.president, t.hash).expect(200); // deux fois : sans effet
      await sign(g, g.members[1], t.hash).expect(200);

      const start = await http().post(`/groups/${g.groupId}/start`).set(auth(g.president.session)).expect(409);
      expect(start.body.message).toContain('Mama Neema');
      expect((await terms(g, g.members[2])).signedBy).toHaveLength(2);

      await sign(g, g.members[2], t.hash).expect(200);
      const signedTerms = await terms(g, g.president);
      expect(signedTerms.allSigned).toBe(true);
      await http().post(`/groups/${g.groupId}/start`).set(auth(g.president.session)).expect(200);
      // Les dates annoncées avant la signature sont celles des tours créés
      const board = await http().get(`/groups/${g.groupId}/cycles`).set(auth(g.president.session)).expect(200);
      expect((Object.values(signedTerms.dueDates) as string[]).sort((a, b) => a.localeCompare(b))).toEqual(
        board.body.cycles.map((c: { dueDate: string }) => c.dueDate),
      );

      const history = await http().get(`/groups/${g.groupId}/history`).set(auth(g.members[2].session)).expect(200);
      expect(history.body.events.filter((e: { action: string }) => e.action === 'group.terms_signed')).toHaveLength(3);
      // Une fois démarré, le règlement est figé
      await sign(g, g.members[2], t.hash).expect(409);
    });

    it("changer l'ordre (ou le montant) annule les signatures : il faut re-signer", async () => {
      const g = await draftGroup(2);
      await order(g, g.members).expect(200);
      const before = await terms(g, g.president);
      for (const m of g.members) await sign(g, m, before.hash).expect(200);
      expect((await terms(g, g.president)).allSigned).toBe(true);

      await order(g, [...g.members].reverse()).expect(200);
      const after = await terms(g, g.president);
      expect(after.hash).not.toBe(before.hash);
      expect(after).toMatchObject({ signedBy: [], allSigned: false });
      // Signer l'ancien règlement : refusé
      await sign(g, g.members[1], before.hash).expect(409);

      await http().patch(`/groups/${g.groupId}`).set(auth(g.president.session)).send({ contributionAmountMinor: 30000 }).expect(200);
      expect((await terms(g, g.president)).hash).not.toBe(after.hash);
    });

    it("un non-membre ne signe pas", async () => {
      const g = await draftGroup(2);
      await order(g, g.members).expect(200);
      const t = await terms(g, g.president);
      const outsider = (await api.signUp()).session;
      await http().post(`/groups/${g.groupId}/sign`).set(auth(outsider)).send({ termsHash: t.hash }).expect(404);
    });
  });

  describe('démarrage', () => {
    it("refuse de démarrer sans ordre complet", async () => {
      const g = await draftGroup(3);
      await http().post(`/groups/${g.groupId}/start`).set(auth(g.president.session)).expect(409);
    });

    it('un cycle par membre, échéances hebdomadaires ; ensuite tout est figé', async () => {
      const g = await startedGroup(3);
      const board = await http().get(`/groups/${g.groupId}/cycles`).set(auth(g.members[1].session)).expect(200);
      expect(board.body.cycles).toEqual([
        expect.objectContaining({ cycleNumber: 1, dueDate: inDays(1), status: 'open', confirmedCount: 0, expectedCount: 2 }),
        expect.objectContaining({ cycleNumber: 2, dueDate: inDays(8), status: 'upcoming' }),
        expect.objectContaining({ cycleNumber: 3, dueDate: inDays(15), status: 'upcoming' }),
      ]);
      expect(board.body.cycles.map((c: { beneficiary: { fullName: string } }) => c.beneficiary.fullName)).toEqual([
        'Mama Furaha',
        'Papa Jean',
        'Mama Neema',
      ]);

      const p = auth(g.president.session);
      await http().put(`/groups/${g.groupId}/turn-order`).set(p).send({ membershipIds: g.members.map((m) => m.membershipId) }).expect(409);
      await http().patch(`/groups/${g.groupId}`).set(p).send({ name: 'Autre nom' }).expect(409);
      await http().post(`/groups/${g.groupId}/start`).set(p).expect(409);
      // Les invitations sont closes
      const late = (await api.signUp()).session;
      await http().post('/groups/join').set(auth(late)).send({ code: g.code, acceptRules: true }).expect(404);
    });

    it('mensuel : 31 janvier → fin février → 31 mars', async () => {
      const year = new Date().getUTCFullYear() + 1;
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      const g = await startedGroup(3, { frequency: 'monthly', startDate: `${year}-01-31` });
      const board = await http().get(`/groups/${g.groupId}/cycles`).set(auth(g.president.session)).expect(200);
      expect(board.body.cycles.map((c: { dueDate: string }) => c.dueDate)).toEqual([
        `${year}-01-31`,
        `${year}-02-${leap ? '29' : '28'}`,
        `${year}-03-31`,
      ]);
    });

    it('le président peut corriger le brouillon avant de démarrer', async () => {
      const g = await draftGroup(2);
      const res = await http()
        .patch(`/groups/${g.groupId}`)
        .set(auth(g.president.session))
        .send({ startDate: inDays(10), contributionAmountMinor: 50000 })
        .expect(200);
      expect(res.body).toMatchObject({ startDate: inDays(10), contributionAmountMinor: 50000, currency: 'CDF' });
      await http().patch(`/groups/${g.groupId}`).set(auth(g.members[1].session)).send({ name: 'X' + 'y'.repeat(3) }).expect(403);
      await http().patch(`/groups/${g.groupId}`).set(auth(g.president.session)).send({ maxMembers: 1 }).expect(400);
    });
  });

  describe('déclaration et confirmation', () => {
    it('mobile money : déclarée par le payeur, confirmée par le bénéficiaire', async () => {
      const g = await startedGroup(3);
      const [beneficiary, payer] = g.members;
      const tx = txRef();
      const declared = await declare(g.groupId, 1, payer, { method: 'mpesa', txReference: tx.toLowerCase() }).expect(201);
      expect(declared.body).toMatchObject({ status: 'declared', txReference: tx, isLate: false, replayed: false });

      let cycle = await http().get(`/groups/${g.groupId}/cycles/1`).set(auth(beneficiary.session)).expect(200);
      expect(cycle.body.payers.map((p: { fullName: string; status: string }) => [p.fullName, p.status])).toEqual([
        ['Papa Jean', 'declared'],
        ['Mama Neema', 'expected'],
      ]);

      await decide(declared.body.id, g.members[2], 'confirm').expect(403);
      const confirmed = await decide(declared.body.id, beneficiary, 'confirm').expect(200);
      expect(confirmed.body).toMatchObject({ status: 'confirmed', cycleStatus: 'open' });
      await decide(declared.body.id, beneficiary, 'confirm').expect(409);

      cycle = await http().get(`/groups/${g.groupId}/cycles/1`).set(auth(payer.session)).expect(200);
      expect(cycle.body.payers[0]).toMatchObject({ status: 'confirmed', decisions: [expect.objectContaining({ decision: 'confirm', membershipId: beneficiary.membershipId })] });
    });

    it('refuse : bénéficiaire qui cotise, mauvais montant, ID manquant, ID déjà utilisé, double déclaration', async () => {
      const g = await startedGroup(3);
      const [beneficiary, a, b] = g.members;
      const tx = txRef();
      await declare(g.groupId, 1, beneficiary, { method: 'mpesa', txReference: txRef() }).expect(400);
      await declare(g.groupId, 1, a, { method: 'mpesa', txReference: txRef(), amountMinor: AMOUNT - 1 }).expect(400);
      await declare(g.groupId, 1, a, { method: 'airtel' }).expect(400);
      await declare(g.groupId, 1, a, { method: 'mpesa', txReference: tx }).expect(201);
      const reused = await declare(g.groupId, 1, b, { method: 'mpesa', txReference: tx }).expect(409);
      expect(reused.body.message).toContain('déjà été utilisé');
      await declare(g.groupId, 1, a, { method: 'orange', txReference: txRef() }).expect(409);
      await declare(g.groupId, 9, b, { method: 'mpesa', txReference: txRef() }).expect(404);
    });

    it('renvoyer la même déclaration (même offlineId) ne crée pas de doublon', async () => {
      const g = await startedGroup(2);
      const offlineId = randomUUID();
      const body = { method: 'mpesa', txReference: txRef(), offlineId };
      const first = await declare(g.groupId, 1, g.members[1], body).expect(201);
      const again = await declare(g.groupId, 1, g.members[1], body).expect(201);
      expect(again.body).toMatchObject({ id: first.body.id, replayed: true });
    });

    it('espèces : il faut le bénéficiaire ET le témoin', async () => {
      const g = await startedGroup(3);
      const [beneficiary, payer, witness] = g.members;
      await declare(g.groupId, 1, payer, { method: 'cash' }).expect(400);
      await declare(g.groupId, 1, payer, { method: 'cash', witnessMembershipId: beneficiary.membershipId }).expect(400);
      const declared = await declare(g.groupId, 1, payer, { method: 'cash', witnessMembershipId: witness.membershipId }).expect(201);

      const afterReceiver = await decide(declared.body.id, beneficiary, 'confirm').expect(200);
      expect(afterReceiver.body.status).toBe('declared');
      await decide(declared.body.id, payer, 'witness').expect(403);
      const afterWitness = await decide(declared.body.id, witness, 'witness').expect(200);
      expect(afterWitness.body.status).toBe('confirmed');
    });

    it('contestation avec motif, puis confirmation qui la clôt', async () => {
      const g = await startedGroup(3);
      const [beneficiary, payer] = g.members;
      const declared = await declare(g.groupId, 1, payer, { method: 'mpesa', txReference: txRef() }).expect(201);
      await decide(declared.body.id, payer, 'dispute', 'test').expect(403);
      await decide(declared.body.id, beneficiary, 'dispute').expect(400);
      const disputed = await decide(declared.body.id, beneficiary, 'dispute', "Je n'ai rien reçu").expect(200);
      expect(disputed.body.status).toBe('disputed');

      const confirmed = await decide(declared.body.id, beneficiary, 'confirm').expect(200);
      expect(confirmed.body.status).toBe('confirmed');
      const { rows } = await api.db.query<{ status: string }>(
        'SELECT status FROM disputes WHERE contribution_id = $1',
        [declared.body.id],
      );
      expect(rows.map((r) => r.status)).toEqual(['resolved_confirmed']);
    });

    it("le président valide après le bénéficiaire, jamais à sa place ; sa rubrique dit qui l'on attend", async () => {
      const g = await startedGroup(3);
      const [president, jean, neema] = g.members;
      const rubric = async () =>
        (await http().get(`/groups/${g.groupId}/payments-to-confirm`).set(auth(president.session)).expect(200)).body;
      await finishTurn1(g);
      expect(await rubric()).toEqual([]);
      const { id } = (await declare(g.groupId, 2, neema, { method: 'mpesa', txReference: txRef() }).expect(201)).body;

      // Avant le bénéficiaire : refusé, et le président ne peut pas dire « J'ai reçu » pour lui
      expect(await rubric()).toEqual([expect.objectContaining({ contributionId: id, cycleNumber: 2, myAction: null, waitingFor: ['Papa Jean'] })]);
      await decide(id, president, 'validate').expect(409);
      await decide(id, president, 'confirm').expect(403);

      const received = await decide(id, jean, 'confirm').expect(200);
      expect(received.body).toMatchObject({ status: 'declared', cycleStatus: null });
      const row = async () =>
        (await http().get(`/groups/${g.groupId}/cycles/2`).set(auth(jean.session)).expect(200)).body.payers.find((p: { membershipId: string }) => p.membershipId === neema.membershipId);
      expect(await row()).toMatchObject({ status: 'declared', awaitingPresident: true });
      expect(await rubric()).toEqual([expect.objectContaining({ myAction: 'validate', waitingFor: [] })]);
      await http().get(`/contributions/${id}/receipt`).set(auth(neema.session)).expect(409);

      // Ni le payeur ni le bénéficiaire ne valident ; le bénéficiaire ne se dédit pas
      await decide(id, neema, 'validate').expect(403);
      await decide(id, jean, 'validate').expect(403);
      await decide(id, jean, 'dispute', 'Finalement non').expect(409);

      const validated = await decide(id, president, 'validate').expect(200);
      expect(validated.body.status).toBe('confirmed');
      await decide(id, president, 'validate').expect(409);
      expect(await row()).toMatchObject({ status: 'confirmed', awaitingPresident: false });
      expect(await rubric()).toEqual([]);

      await http().get(`/groups/${g.groupId}/payments-to-confirm`).set(auth(jean.session)).expect(403);
      const outsider = (await api.signUp()).session;
      await http().get(`/groups/${g.groupId}/payments-to-confirm`).set(auth(outsider)).expect(404);
    });

    it('menu « À vérifier » : chacun voit seulement ce qui attend sa réponse', async () => {
      const g = await startedGroup(3);
      const [president, jean, neema] = g.members;
      const mine = async (session: Parameters<typeof auth>[0]) =>
        (await http().get('/me/payments-to-verify').set(auth(session)).expect(200)).body;
      await finishTurn1(g);
      const { id } = (await declare(g.groupId, 2, neema, { method: 'mpesa', txReference: txRef() }).expect(201)).body;

      // D'abord le bénéficiaire ; ni la payeuse ni le président n'ont quelque chose à vérifier
      expect(await mine(jean.session)).toEqual([
        expect.objectContaining({ kind: 'contribution', contributionId: id, groupId: g.groupId, cycleNumber: 2, myAction: 'confirm' }),
      ]);
      expect(await mine(neema.session)).toEqual([]);
      expect(await mine(president.session)).toEqual([]);

      // Puis le président ; le bénéficiaire a déjà répondu
      await decide(id, jean, 'confirm').expect(200);
      expect(await mine(jean.session)).toEqual([]);
      expect(await mine(neema.session)).toEqual([]);
      expect(await mine(president.session)).toEqual([expect.objectContaining({ contributionId: id, myAction: 'validate' })]);
      await decide(id, president, 'validate').expect(200);
      expect(await mine(president.session)).toEqual([]);

      // Espèces : le témoin aussi. Hors de la tontine : rien, et rien sans connexion
      const cash = (await declare(g.groupId, 2, president, { method: 'cash', witnessMembershipId: neema.membershipId }).expect(201)).body.id;
      expect(await mine(neema.session)).toEqual([expect.objectContaining({ contributionId: cash, myAction: 'witness' })]);
      expect(await mine((await api.signUp()).session)).toEqual([]);
      await http().get('/me/payments-to-verify').expect(401);
    });

    it('espèces chez le président : le payeur ou le président marque, le bénéficiaire confirme', async () => {
      const g = await startedGroup(4);
      const [president, jean, neema, kabila] = g.members;
      const mark = (by: typeof president, payer: typeof president, extra: object = {}) =>
        declare(g.groupId, 2, by, { method: 'cash', payerMembershipId: payer.membershipId, ...extra });
      // Tour 1, le président reçoit : il ne marque pas pour un autre
      await declare(g.groupId, 1, president, { method: 'cash', payerMembershipId: jean.membershipId }).expect(403);
      await finishTurn1(g);

      // Le payeur marque : le témoin est le président, sans le choisir ; un autre témoin est refusé
      await declare(g.groupId, 2, neema, { method: 'cash', witnessMembershipId: kabila.membershipId }).expect(400);
      const byPayer = (await declare(g.groupId, 2, neema, { method: 'cash' }).expect(201)).body;
      expect(byPayer.witnessMembershipId).toBe(president.membershipId);
      await mark(president, neema).expect(409);

      // Refus : un membre pour un autre, autre chose que des espèces, le bénéficiaire, un inconnu
      await mark(neema, kabila).expect(403);
      await mark(president, kabila, { method: 'mpesa', txReference: txRef() }).expect(400);
      await mark(president, jean).expect(400);
      await declare(g.groupId, 2, president, { method: 'cash', payerMembershipId: randomUUID() }).expect(400);

      // Le président marque : il a vu l'argent, il ne reste que le bénéficiaire
      const byPresident = (await mark(president, kabila).expect(201)).body;
      expect(byPresident).toMatchObject({ payerMembershipId: kabila.membershipId, status: 'declared' });
      await declare(g.groupId, 2, kabila, { method: 'cash' }).expect(409);
      await decide(byPresident.id, president, 'confirm').expect(403);
      await decide(byPresident.id, president, 'witness').expect(409);
      expect((await decide(byPresident.id, jean, 'confirm').expect(200)).body.status).toBe('confirmed');
    });

    it('le président payeur, bénéficiaire ou témoin ne répond pas une deuxième fois', async () => {
      const g = await startedGroup(3);
      const [president, jean, neema] = g.members;
      const rubric = async () =>
        (await http().get(`/groups/${g.groupId}/payments-to-confirm`).set(auth(president.session)).expect(200)).body;
      await finishTurn1(g);
      const cash = (await declare(g.groupId, 2, neema, { method: 'cash', witnessMembershipId: president.membershipId }).expect(201)).body.id;
      expect(await rubric()).toEqual([expect.objectContaining({ myAction: 'witness', waitingFor: ['Papa Jean'] })]);
      await decide(cash, jean, 'confirm').expect(200);
      await decide(cash, president, 'validate').expect(403);
      expect((await decide(cash, president, 'witness').expect(200)).body.status).toBe('confirmed');

      const mine = (await declare(g.groupId, 2, president, { method: 'mpesa', txReference: txRef() }).expect(201)).body.id;
      expect((await decide(mine, jean, 'confirm').expect(200)).body.status).toBe('confirmed');
    });

    it("« J'ai reçu » attend que le tour ait commencé ; un seul tour en cours à la fois", async () => {
      const g = await startedGroup(3);
      const [president, jean, neema] = g.members;
      const statuses = async () =>
        (await http().get(`/groups/${g.groupId}/cycles`).set(auth(jean.session)).expect(200)).body.cycles.map((c: { status: string }) => c.status);
      // Payer en avance et témoigner : permis ; confirmer : pas encore
      const early = (await declare(g.groupId, 2, neema, { method: 'cash', witnessMembershipId: president.membershipId }).expect(201)).body.id;
      await decide(early, president, 'witness').expect(200);
      const refused = await decide(early, jean, 'confirm').expect(409);
      expect(refused.body.message).toContain("n'a pas encore commencé");
      expect(await statuses()).toEqual(['open', 'upcoming', 'upcoming']);

      const first = (await declare(g.groupId, 1, jean, { method: 'mpesa', txReference: txRef() }).expect(201)).body.id;
      const rubric = (await http().get(`/groups/${g.groupId}/payments-to-confirm`).set(auth(president.session)).expect(200)).body;
      expect(rubric).toEqual([
        expect.objectContaining({ cycleNumber: 1, started: true, myAction: 'confirm', waitingFor: [] }),
        expect.objectContaining({ cycleNumber: 2, started: false, myAction: null, waitingFor: ['Papa Jean'] }),
      ]);
      await decide(first, president, 'confirm').expect(200);
      const second = (await declare(g.groupId, 1, neema, { method: 'mpesa', txReference: txRef() }).expect(201)).body.id;
      await decide(second, president, 'confirm').expect(200);
      expect(await statuses()).toEqual(['completed', 'open', 'upcoming']);
      expect((await decide(early, jean, 'confirm').expect(200)).body.status).toBe('confirmed');
    });

    it('tour terminé en avance (avant cette règle) : le suivant attend, puis la tontine reprend sans se bloquer', async () => {
      const g = await startedGroup(3);
      await api.db.transaction({ type: 'system' }, (q) =>
        q.query(`UPDATE cycles SET status = 'completed' WHERE group_id = $1 AND cycle_number = 2`, [g.groupId]),
      );
      await finishTurn1(g);
      const board = await http().get(`/groups/${g.groupId}/cycles`).set(auth(g.president.session)).expect(200);
      expect(board.body.cycles.map((c: { status: string }) => c.status)).toEqual(['completed', 'completed', 'open']);
    });

    it("la base refuse elle-même un paiement confirmé sans le président", async () => {
      const g = await startedGroup(3);
      const [president, jean, neema] = g.members;
      const { id } = (await declare(g.groupId, 2, neema, { method: 'mpesa', txReference: txRef() }).expect(201)).body;
      const sql = (text: string, params: unknown[]) => api.db.transaction({ type: 'system' }, (q) => q.query(text, params));
      await finishTurn1(g);
      const validate = "INSERT INTO confirmations (contribution_id, confirmed_by, decision) VALUES ($1, $2, 'validate')";
      await expect(sql(validate, [id, president.membershipId])).rejects.toThrow(/après la confirmation du receveur/);
      await decide(id, jean, 'confirm').expect(200);
      await expect(sql(validate, [id, neema.membershipId])).rejects.toThrow(/seul le président/);
      await expect(sql("UPDATE contributions SET status = 'confirmed' WHERE id = $1", [id])).rejects.toThrow(/non validée par le président/);
    });

    it('en retard : signalé avant déclaration, et marqué sur la déclaration', async () => {
      const g = await startedGroup(2);
      await api.db.transaction({ type: 'system' }, (q) =>
        q.query(`UPDATE cycles SET due_date = current_date - 3 WHERE group_id = $1 AND cycle_number = 1`, [g.groupId]),
      );
      const before = await http().get(`/groups/${g.groupId}/cycles/1`).set(auth(g.president.session)).expect(200);
      expect(before.body.payers[0].status).toBe('late');
      const declared = await declare(g.groupId, 1, g.members[1], { method: 'mpesa', txReference: txRef() }).expect(201);
      expect(declared.body.isLate).toBe(true);
    });

    it("reçu : numéro unique et QR qui renvoie à l'événement de confirmation du journal", async () => {
      const g = await startedGroup(3);
      const [beneficiary, payer, other] = g.members;
      const tx = txRef();
      const d = await declare(g.groupId, 1, payer, { method: 'airtel', txReference: tx }).expect(201);
      await http().get(`/contributions/${d.body.id}/receipt`).set(auth(payer.session)).expect(409);
      await decide(d.body.id, beneficiary, 'confirm').expect(200);

      const r = await http().get(`/contributions/${d.body.id}/receipt`).set(auth(other.session)).expect(200);
      expect(r.body).toMatchObject({
        groupName: 'Likelemba Kenya',
        cycleNumber: 1,
        currency: 'CDF',
        amountMinor: AMOUNT,
        method: 'airtel',
        txReference: tx,
        payer: { fullName: 'Papa Jean' },
        beneficiary: { fullName: 'Mama Furaha' },
        witness: null,
      });
      expect(r.body.receiptNumber).toMatch(/^MCH-\d{8}$/);
      expect(r.body.qrPayload).toBe(
        `MCHANGO1|${r.body.receiptNumber}|${d.body.id}|${g.groupId}|${r.body.audit.seq}|${r.body.audit.hash}`,
      );

      const event = await api.db.query<{ action: string; payload: string }>(
        'SELECT action, payload FROM audit_log WHERE chain_id = $1 AND seq = $2 AND hash = $3',
        [`group:${g.groupId}`, r.body.audit.seq, r.body.audit.hash],
      );
      expect(event.rows[0].action).toBe('contributions.update');
      expect(JSON.parse(event.rows[0].payload)).toMatchObject({ id: d.body.id, status: 'confirmed' });

      const d2 = await declare(g.groupId, 1, other, { method: 'mpesa', txReference: txRef() }).expect(201);
      await decide(d2.body.id, beneficiary, 'confirm').expect(200);
      const r2 = await http().get(`/contributions/${d2.body.id}/receipt`).set(auth(other.session)).expect(200);
      expect(r2.body.receiptNumber).not.toBe(r.body.receiptNumber);

      const outsider = (await api.signUp()).session;
      await http().get(`/contributions/${d.body.id}/receipt`).set(auth(outsider)).expect(404);
    });

    it("historique : les événements de la chaîne du groupe, dans l'ordre, avec les noms", async () => {
      const g = await startedGroup(2);
      const page = await http().get(`/groups/${g.groupId}/history`).set(auth(g.members[1].session)).expect(200);
      const events = page.body.events as { seq: number; action: string; actor_name: string; created_at: string }[];
      expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
      expect(events[0]).toMatchObject({ action: 'groups.insert', actor_name: 'Mama Furaha' });
      expect(events[0].created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

      const next = await http()
        .get(`/groups/${g.groupId}/history?afterSeq=${events.length - 1}`)
        .set(auth(g.president.session))
        .expect(200);
      expect(next.body.events.map((e: { seq: number }) => e.seq)).toEqual([events.length]);

      const outsider = (await api.signUp()).session;
      await http().get(`/groups/${g.groupId}/history`).set(auth(outsider)).expect(404);
    });

    it("aperçu d'un code : on voit les règles avant d'accepter", async () => {
      const g = await draftGroup(2);
      const newcomer = (await api.signUp()).session;
      const preview = await http().post('/groups/preview').set(auth(newcomer)).send({ code: g.code }).expect(200);
      expect(preview.body).toEqual({
        name: 'Likelemba Kenya',
        type: 'informel',
        category: 'community',
        currency: 'CDF',
        contributionAmountMinor: AMOUNT,
        frequency: 'weekly',
        payoutMode: 'direct_to_beneficiary',
        startDate: inDays(1),
        // Hebdomadaire, groupe complet à 30 : du premier au 30e tour
        firstDueDate: inDays(1),
        lastDueDate: inDays(1 + 29 * 7),
        payday: null,
        paydayShift: null,
        presidentFeeBps: 0,
        status: 'draft',
        maxMembers: 30,
        memberCount: 2,
        presidentName: 'Mama Furaha',
      });
      await http().post('/groups/preview').set(auth(newcomer)).send({ code: 'ZZZZ-ZZZZ' }).expect(404);
    });

    it("rotation complète : chaque tour se clôt, le suivant s'ouvre, puis le groupe est terminé", async () => {
      const g = await startedGroup(3);
      for (let cycle = 1; cycle <= 3; cycle++) {
        const beneficiary = g.members[cycle - 1];
        const payers = g.members.filter((m) => m !== beneficiary);
        let last: { cycleStatus: string } | undefined;
        for (const payer of payers) {
          const d = await declare(g.groupId, cycle, payer, { method: 'mpesa', txReference: txRef() }).expect(201);
          last = (await decide(d.body.id, beneficiary, 'confirm').expect(200)).body;
          if (g.president !== payer && g.president !== beneficiary) {
            last = (await decide(d.body.id, g.president, 'validate').expect(200)).body;
          }
        }
        expect(last!.cycleStatus).toBe('completed');
      }
      const board = await http().get(`/groups/${g.groupId}/cycles`).set(auth(g.president.session)).expect(200);
      expect(board.body.cycles.map((c: { status: string }) => c.status)).toEqual(['completed', 'completed', 'completed']);
      const detail = await http().get(`/groups/${g.groupId}`).set(auth(g.president.session)).expect(200);
      expect(detail.body.status).toBe('closed');
      await declare(g.groupId, 1, g.members[1], { method: 'mpesa', txReference: txRef() }).expect(409);

      const check = await api.db.query<{ broken: string | null; events: number }>(
        `SELECT audit_verify_chain($1) AS broken,
                (SELECT count(*)::int FROM audit_log WHERE chain_id = $1) AS events`,
        [`group:${g.groupId}`],
      );
      expect(check.rows[0].broken).toBeNull();
      expect(check.rows[0].events).toBeGreaterThan(20);
    });

    it('relance : mêmes règles et même ordre, rien de payé, nouvelle signature de chacun', async () => {
      const g = await startedGroup(3);
      const [furaha, jean, neema] = g.members;
      const relaunch = (who: Member, body: object) =>
        http().post(`/groups/${g.groupId}/relaunch`).set(auth(who.session)).send(body);
      // Pas avant la fin
      await relaunch(furaha, { startDate: inDays(7) }).expect(409);
      for (let cycle = 1; cycle <= 3; cycle++) {
        for (const payer of g.members.filter((_, i) => i !== cycle - 1)) {
          const d = await declare(g.groupId, cycle, payer, { method: 'mpesa', txReference: txRef() }).expect(201);
          await decide(d.body.id, g.members[cycle - 1], 'confirm').expect(200);
          if (cycle > 1 && payer !== furaha) await decide(d.body.id, furaha, 'validate').expect(200);
        }
      }
      await relaunch(jean, { startDate: inDays(7) }).expect(403);
      // Le président ne peut pas s'exclure
      await relaunch(furaha, { startDate: inDays(7), membershipIds: [jean.membershipId, neema.membershipId] }).expect(400);
      const next = (await relaunch(furaha, { startDate: inDays(7) }).expect(201)).body;
      expect(next).toMatchObject({ status: 'draft', contributionAmountMinor: AMOUNT, startDate: inDays(7), memberCount: 3 });
      await relaunch(furaha, { startDate: inDays(7) }).expect(409);

      const old = await http().get(`/groups/${g.groupId}`).set(auth(jean.session)).expect(200);
      expect(old.body).toMatchObject({ status: 'closed', relaunched: true, nextGroupId: next.id });

      const draft = await http().get(`/groups/${next.id}`).set(auth(jean.session)).expect(200);
      expect(draft.body.members.map((m: { fullName: string; turnOrder: number }) => [m.turnOrder, m.fullName])).toEqual([
        [1, 'Mama Furaha'],
        [2, 'Papa Jean'],
        [3, 'Mama Neema'],
      ]);
      // Être repris ne vaut pas accord : personne n'a signé, la tontine ne démarre pas
      expect(draft.body.terms).toMatchObject({ ready: true, signedBy: [], allSigned: false });
      await http().post(`/groups/${next.id}/start`).set(auth(furaha.session)).expect(409);

      // Papa Jean ne continue pas : il se retire, l'ordre est à refaire, les deux autres démarrent
      await http().post(`/groups/${next.id}/leave`).set(auth(furaha.session)).expect(403);
      await http().post(`/groups/${next.id}/leave`).set(auth(jean.session)).expect(200);
      await http().get(`/groups/${next.id}`).set(auth(jean.session)).expect(404);
      const left = await http().get(`/groups/${next.id}`).set(auth(furaha.session)).expect(200);
      expect(left.body.memberCount).toBe(2);
      expect(left.body.terms.ready).toBe(false);
      await http()
        .put(`/groups/${next.id}/turn-order`)
        .set(auth(furaha.session))
        .send({ membershipIds: left.body.members.map((m: { membershipId: string }) => m.membershipId) })
        .expect(200);
      await api.signTerms(next.id, [furaha.session, neema.session]);
      await http().post(`/groups/${next.id}/start`).set(auth(furaha.session)).expect(200);
      const board = await http().get(`/groups/${next.id}/cycles`).set(auth(neema.session)).expect(200);
      expect(board.body.cycles.map((c: { confirmedCount: number }) => c.confirmedCount)).toEqual([0, 0]);
      await http().post(`/groups/${next.id}/leave`).set(auth(neema.session)).expect(409);
    });

    it('relance avec une partie des membres : ordre resserré', async () => {
      const g = await startedGroup(3);
      const [furaha, jean, neema] = g.members;
      await api.db.transaction({ type: 'system' }, (q) =>
        q.query(`UPDATE groups SET status = 'closed' WHERE id = $1`, [g.groupId]),
      );
      const next = await http()
        .post(`/groups/${g.groupId}/relaunch`)
        .set(auth(furaha.session))
        .send({ startDate: inDays(7), membershipIds: [neema.membershipId, furaha.membershipId] })
        .expect(201);
      const draft = await http().get(`/groups/${next.body.id}`).set(auth(neema.session)).expect(200);
      expect(draft.body.members.map((m: { fullName: string; turnOrder: number }) => [m.turnOrder, m.fullName])).toEqual([
        [1, 'Mama Furaha'],
        [2, 'Mama Neema'],
      ]);
      // Celui qui ne continue pas sait que la tontine est relancée, sans voir le nouveau groupe
      const old = await http().get(`/groups/${g.groupId}`).set(auth(jean.session)).expect(200);
      expect(old.body).toMatchObject({ relaunched: true, nextGroupId: null });
    });

    it('carnet personnel : versé, reçu, prochains paiements et mon tour, toutes tontines confondues', async () => {
      const g = await startedGroup(3);
      const [furaha, jean] = g.members;
      const d = await declare(g.groupId, 1, jean, { method: 'mpesa', txReference: txRef() }).expect(201);
      await decide(d.body.id, furaha, 'confirm').expect(200);

      const mine = (await http().get('/me/carnet').set(auth(jean.session)).expect(200)).body;
      expect(mine.totals).toEqual([{ currency: 'CDF', paidMinor: AMOUNT, receivedMinor: 0 }]);
      expect(mine.groups[0]).toMatchObject({
        groupId: g.groupId,
        myTurn: { cycleNumber: 2, status: 'upcoming' },
        // Avancement du tour en cours, montré sur l'accueil
        openTurn: { cycleNumber: 1, confirmedCount: 1, expectedCount: 2 },
        paidCount: 1,
        paidMinor: AMOUNT,
        receivedMinor: 0,
        pendingCount: 0,
      });
      // Tour 2 : c'est mon tour (je reçois de 2 membres) ; tour 3 : je paie Mama Neema
      expect(mine.upcoming.map((u: { kind: string; cycleNumber: number; amountMinor: number; counterpart: string | null }) => [u.kind, u.cycleNumber, u.amountMinor, u.counterpart])).toEqual([
        ['receive', 2, 2 * AMOUNT, null],
        ['pay', 3, AMOUNT, 'Mama Neema'],
      ]);

      // La photo de qui reçoit, montrée avant de payer ; rien quand c'est moi qui reçois
      expect(mine.upcoming[1].counterpartPhoto).toMatch(/^\/users\/.+\/photo\?v=/);
      expect(mine.upcoming[0].counterpartPhoto).toBeNull();

      const hers = (await http().get('/me/carnet').set(auth(furaha.session)).expect(200)).body;
      expect(hers.totals).toEqual([{ currency: 'CDF', paidMinor: 0, receivedMinor: AMOUNT }]);
      expect(hers.upcoming.map((u: { kind: string; cycleNumber: number }) => [u.kind, u.cycleNumber])).toEqual([
        ['receive', 1],
        ['pay', 2],
      ]);

      const outsider = (await api.signUp()).session;
      expect((await http().get('/me/carnet').set(auth(outsider)).expect(200)).body).toEqual({ totals: [], upcoming: [], groups: [] });
      await http().get('/me/carnet').expect(401);
    });

    it("un non-membre ne voit ni le tableau ni les cotisations", async () => {
      const g = await startedGroup(2);
      const d = await declare(g.groupId, 1, g.members[1], { method: 'mpesa', txReference: txRef() }).expect(201);
      const outsider = (await api.signUp()).session;
      await http().get(`/groups/${g.groupId}/cycles`).set(auth(outsider)).expect(404);
      await http().post(`/contributions/${d.body.id}/decisions`).set(auth(outsider)).send({ decision: 'dispute', note: 'x' }).expect(404);
    });
  });
});
