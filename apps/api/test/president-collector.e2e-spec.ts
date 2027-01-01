import { randomUUID } from 'node:crypto';
import { TestApi, type TestSession } from './helpers.js';
import { account, CollectorTontines, txRef } from './president-collector.js';
import { auth, day, Tontines } from './tontines.js';

// Le président collecte : numéros, paiements, remise (spec/president-collecteur.md)
describe('Le président collecte (e2e)', { timeout: 60_000 }, () => {
  let api: TestApi;
  let c: CollectorTontines;

  beforeAll(async () => {
    api = await TestApi.start();
    c = new CollectorTontines(api);
  });
  afterAll(async () => {
    await api.close();
  });

  const rules = (more: object) => ({ name: 'Kwetu', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: day(3), ...more });
  const patch = (who: TestSession, id: string, body: object, status: number) =>
    api.http().patch(`/groups/${id}`).set(auth(who)).send(body).expect(status);

  describe('les numéros', () => {
    it('un ou deux numéros ; refus : aucun, trois, même opérateur, même numéro, numéro faux, paiement direct', async () => {
      const [joseph] = await c.people(1);
      const create = (more: object, status: number) => c.post(joseph, '/groups', rules(more), status);
      const president = { payoutMode: 'president' };
      const one = await create({ ...president, collectionAccounts: [account()] }, 201);
      expect(one).toMatchObject({ payoutMode: 'president', collectionAccounts: [{ operator: 'mpesa' }] });
      expect((await create({ ...president, collectionAccounts: [account('mpesa'), account('airtel')] }, 201)).collectionAccounts).toHaveLength(2);

      await create(president, 400);
      await create({ ...president, collectionAccounts: [] }, 400);
      await create({ ...president, collectionAccounts: [account('mpesa'), account('airtel'), account('orange')] }, 400);
      await create({ ...president, collectionAccounts: [account('mpesa'), account('mpesa')] }, 400);
      const same = account('mpesa');
      await create({ ...president, collectionAccounts: [same, { ...same, operator: 'airtel' }] }, 400);
      await create({ ...president, collectionAccounts: [{ ...same, phone: '12' }] }, 400);
      await create({ ...president, collectionAccounts: [{ ...same, operator: 'cash' }] }, 400);
      await create({ collectionAccounts: [same] }, 400);
      await create({ payoutMode: 'treasurer' }, 400);
    });

    it('en préparation, changer un numéro annule les signatures ; après le démarrage, tout est figé, même dans la base', async () => {
      const [joseph, marie] = await c.people(2);
      const { id } = await c.post(joseph, '/groups', rules({ payoutMode: 'president', collectionAccounts: [account()] }), 201);
      const { code } = await c.post(joseph, `/groups/${id}/invitations`, {}, 201);
      await c.post(marie, '/groups/join', { code, acceptRules: true }, 200);
      await c.post(joseph, `/groups/${id}/turn-order/draw`, {}, 200);
      await api.signTerms(id, [joseph, marie]);
      expect((await c.get(joseph, `/groups/${id}`)).terms.allSigned).toBe(true);

      await patch(joseph, id, { collectionAccounts: [account('airtel')] }, 200);
      const changed = await c.get(joseph, `/groups/${id}`);
      expect(changed.terms).toMatchObject({ allSigned: false, signedBy: [] });
      expect(changed.collectionAccounts).toHaveLength(1);
      await c.post(joseph, `/groups/${id}/start`, {}, 409);
      await patch(marie, id, { collectionAccounts: [account()] }, 403);

      // Passer en paiement direct retire les numéros ; y revenir en demande de nouveaux
      await patch(joseph, id, { payoutMode: 'direct_to_beneficiary' }, 200);
      expect((await c.get(joseph, `/groups/${id}`)).collectionAccounts).toEqual([]);
      await patch(joseph, id, { payoutMode: 'president' }, 400);
      await patch(joseph, id, { collectionAccounts: [account()] }, 400);
      await patch(joseph, id, { payoutMode: 'president', collectionAccounts: [account()] }, 200);

      await api.signTerms(id, [joseph, marie]);
      await c.post(joseph, `/groups/${id}/start`, {}, 200);
      await patch(joseph, id, { collectionAccounts: [account('orange')] }, 409);
      await patch(joseph, id, { payoutMode: 'direct_to_beneficiary' }, 409);
      await expect(c.sql(`UPDATE groups SET payout_mode = 'direct_to_beneficiary' WHERE id = $1`, [id])).rejects.toThrow('figée');
      await expect(c.sql(`UPDATE collection_accounts SET phone = '+243990000001' WHERE group_id = $1 AND status = 'active'`, [id])).rejects.toThrow();
      await expect(c.sql(`UPDATE collection_accounts SET status = 'removed', retired_at = now() WHERE group_id = $1 AND status = 'active'`, [id])).rejects.toThrow('figés');
      await expect(
        c.sql(`INSERT INTO collection_accounts (group_id, operator, phone, holder_name) VALUES ($1, 'orange', '+243990000001', 'Voleur')`, [id]),
      ).rejects.toThrow('majorité');
    });

    it("chacun ne voit que ce qu'il doit voir ; aperçu et journal : numéros masqués", async () => {
      const accounts = [account('mpesa'), account('airtel')];
      const tontine = await c.started(3, accounts);
      const [joseph, marie, paul] = tontine.members;
      const phones = async (who: TestSession) => {
        const body = await c.get(who, `/groups/${tontine.groupId}`);
        expect(body.collectionAccounts.map((a: { phone: string }) => a.phone).sort()).toEqual(accounts.map((a) => a.phone).sort());
        return Object.fromEntries(body.members.filter((m: { phone: string | null }) => m.phone !== null).map((m: { membershipId: string; phone: string }) => [m.membershipId, m.phone]));
      };
      // Tour 1 : Joseph lui-même
      expect(Object.keys(await phones(joseph.session))).toEqual([joseph.id]);
      await c.payTurn(tontine, 1);
      // Tour 2 : Marie. Le président voit son numéro pour la remise, Paul non
      expect(Object.keys(await phones(joseph.session)).sort()).toEqual([joseph.id, marie.id].sort());
      expect(Object.keys(await phones(paul.session))).toEqual([paul.id]);
      const mariePhone = (await phones(marie.session))[marie.id];
      const seenByPaul = JSON.stringify([
        await c.get(paul.session, `/groups/${tontine.groupId}`),
        await c.cycle(tontine, 2, paul),
        await c.get(paul.session, `/groups/${tontine.groupId}/history`),
      ]);
      expect(seenByPaul).not.toContain(mariePhone);

      const history = JSON.stringify(await c.get(paul.session, `/groups/${tontine.groupId}/history`));
      for (const a of accounts) {
        expect(history).not.toContain(a.phone);
        expect(history).toContain(`${a.phone.slice(0, 6)}*****${a.phone.slice(-2)}`);
      }

      // Aperçu avant de rejoindre
      const draft = await c.post(joseph.session, '/groups', rules({ payoutMode: 'president', collectionAccounts: accounts }), 201);
      const { code } = await c.post(joseph.session, `/groups/${draft.id}/invitations`, {}, 201);
      const preview = await c.post(paul.session, '/groups/preview', { code }, 200);
      expect(preview.collectionAccounts).toHaveLength(2);
      expect(JSON.stringify(preview)).not.toContain(accounts[0].phone);
      expect(preview.collectionAccounts[0].phone).toMatch(/^\+24399\*{5}\d\d$/);
    });
  });

  describe('un tour', () => {
    it('du début à la fin : paiements, remise, confirmation, tours suivants, tontine terminée, relance', async () => {
      const tontine = await c.started(4);
      const [joseph, marie, paul, aline] = tontine.members;

      // Tour du président : pas de remise, ses « J'ai reçu » suffisent
      expect((await c.cycle(tontine, 1, paul)).remittance).toBeNull();
      await c.collect(tontine, 1);
      expect((await c.cycle(tontine, 1, paul)).status).toBe('completed');

      // Tour de Marie : Paul et Aline paient Joseph, qui ne se paie pas lui-même
      let turn = await c.cycle(tontine, 2, aline);
      expect(turn).toMatchObject({ receiverMembershipId: joseph.id, beneficiaryMembershipId: marie.id, remittance: { amountMinor: 60000, ready: false, late: false, payment: null } });
      expect(turn.payers.map((p: { membershipId: string }) => p.membershipId).sort()).toEqual([paul.id, aline.id].sort());
      const first = await c.pay(tontine, 2, paul);
      expect(first).toMatchObject({ receiverMembershipId: joseph.id, collectionAccountId: expect.any(String) });
      // Seul le président confirme, et « je valide » n'existe pas
      await c.confirm(first, marie, 403);
      await c.confirm(first, aline, 403);
      await c.post(joseph.session, `/contributions/${first.id}/decisions`, { decision: 'validate' }, 403);
      expect((await c.confirm(first, joseph)).status).toBe('confirmed');
      // Pas tout le monde : Joseph attend
      await c.remit(tontine, 2, joseph, {}, 409);
      await c.confirm(await c.pay(tontine, 2, aline), joseph);
      turn = await c.cycle(tontine, 2, aline);
      expect(turn).toMatchObject({ status: 'open', remittance: { ready: true, payment: null } });

      await c.remit(tontine, 2, marie, {}, 403);
      const offlineId = randomUUID();
      const remittance = await c.remit(tontine, 2, joseph, { offlineId });
      expect(remittance).toMatchObject({ amountMinor: 60000, status: 'declared', receiverMembershipId: marie.id, replayed: false });
      expect(await c.remit(tontine, 2, joseph, { offlineId })).toMatchObject({ id: remittance.id, replayed: true });
      await c.remit(tontine, 2, joseph, {}, 409);
      expect((await c.cycle(tontine, 2, aline)).status).toBe('open');

      // À vérifier : chez Marie seulement
      const toVerify = async (who: TestSession) => (await c.get(who, '/me/payments-to-verify')).filter((x: { kind: string }) => x.kind === 'remittance');
      expect(await toVerify(marie.session)).toMatchObject([{ contributionId: remittance.id, amountMinor: 60000, myAction: 'confirm' }]);
      expect(await toVerify(joseph.session)).toEqual([]);

      await c.answer(remittance.id, joseph, { decision: 'confirm' }, 403);
      await c.answer(remittance.id, paul, { decision: 'confirm' }, 403);
      const [stranger] = await c.people(1);
      await c.post(stranger, `/remittances/${remittance.id}/decisions`, { decision: 'confirm' }, 404);
      expect(await c.answer(remittance.id, marie, { decision: 'confirm' })).toMatchObject({ status: 'confirmed', cycleStatus: 'completed' });
      await c.answer(remittance.id, marie, { decision: 'dispute', note: 'Finalement non' }, 409);
      expect((await c.cycle(tontine, 3, aline)).status).toBe('open');

      // Carnet : Marie a reçu 60 000 ; Joseph n'a « reçu » que son propre tour, et sa part compte comme versée
      const carnet = async (who: TestSession) => (await c.get(who, '/me/carnet')).groups.find((g: { groupId: string }) => g.groupId === tontine.groupId);
      expect(await carnet(marie.session)).toMatchObject({ receivedMinor: 60000, paidMinor: 20000 });
      expect(await carnet(joseph.session)).toMatchObject({ receivedMinor: 60000, paidMinor: 20000, openTurn: { expectedCount: 2 } });
      const upcoming = (await c.get(aline.session, '/me/carnet')).upcoming.find((u: { kind: string }) => u.kind === 'pay');
      expect(upcoming).toMatchObject({ cycleNumber: 3, counterpart: 'Joseph' });
      // Joseph ne doit rien « payer » à part : sa part est dans la remise
      expect((await c.get(joseph.session, '/me/carnet')).upcoming.filter((u: { kind: string }) => u.kind === 'pay')).toEqual([]);

      await c.payTurn(tontine, 3);
      await c.payTurn(tontine, 4);
      const closed = await c.get(joseph.session, `/groups/${tontine.groupId}`);
      expect(closed.status).toBe('closed');
      expect((await api.db.query<{ broken: string | null }>('SELECT audit_verify_chain($1) AS broken', [`group:${tontine.groupId}`])).rows[0].broken).toBeNull();

      // Relance : même façon de payer, mais les numéros sont à redonner avant de signer
      const next = await c.post(joseph.session, `/groups/${tontine.groupId}/relaunch`, { startDate: day(5) }, 201);
      const again = await c.get(marie.session, `/groups/${next.id}`);
      expect(again).toMatchObject({ payoutMode: 'president', collectionAccounts: [], terms: { ready: false } });
      await c.post(marie.session, `/groups/${next.id}/sign`, { termsHash: again.terms.hash }, 409);
      await c.post(joseph.session, `/groups/${next.id}/start`, {}, 409);
      await patch(joseph.session, next.id, { collectionAccounts: [account()] }, 200);
      await api.signTerms(next.id, tontine.members.map((m) => m.session));
      await c.post(joseph.session, `/groups/${next.id}/start`, {}, 200);
    });

    it('déclarer : numéro obligatoire, du bon opérateur, de cette tontine ; le président et le bénéficiaire ne paient pas', async () => {
      const tontine = await c.started(3);
      const other = await c.started(2);
      const [joseph, marie, paul] = tontine.members;
      await c.payTurn(tontine, 1);
      const foreign = (await c.get(other.members[0].session, `/groups/${other.groupId}`)).collectionAccounts[0].id;
      await c.pay(tontine, 2, paul, { collectionAccountId: undefined }, 400);
      await c.pay(tontine, 2, paul, { collectionAccountId: foreign }, 400);
      await c.pay(tontine, 2, paul, { method: 'airtel' }, 400);
      await c.pay(tontine, 2, paul, { amountMinor: 19999 }, 400);
      await c.pay(tontine, 2, joseph, {}, 400);
      await c.pay(tontine, 2, marie, {}, 400);
      await c.pay(tontine, 2, paul);
      await c.pay(tontine, 2, paul, {}, 409);
    });

    it('payer en avance : le président confirme tout de suite, la remise attend le tour', async () => {
      const tontine = await c.started(3);
      const [joseph, marie, paul] = tontine.members;
      expect((await c.confirm(await c.pay(tontine, 2, paul), joseph)).status).toBe('confirmed');
      await c.remit(tontine, 2, joseph, {}, 409);
      // Au tour du président, c'est lui qui reçoit pour lui-même : pas de remise
      await c.remit(tontine, 1, joseph, {}, 409);
      await c.payTurn(tontine, 1);
      const r = await c.remit(tontine, 2, joseph);
      expect(r.amountMinor).toBe(40000);
      expect((await c.answer(r.id, marie, { decision: 'confirm' })).cycleStatus).toBe('completed');
    });

    it('espèces : un autre membre est témoin, et le président ne marque pas à la place du membre', async () => {
      const tontine = await c.started(4);
      const [joseph, marie, paul, aline] = tontine.members;
      await c.payTurn(tontine, 1);
      const cash = { method: 'cash', txReference: undefined, collectionAccountId: undefined };
      await c.pay(tontine, 2, paul, cash, 400);
      await c.pay(tontine, 2, paul, { ...cash, witnessMembershipId: joseph.id }, 400);
      await c.pay(tontine, 2, joseph, { ...cash, payerMembershipId: paul.id }, 403);
      const paid = await c.pay(tontine, 2, paul, { ...cash, witnessMembershipId: aline.id });
      expect((await c.confirm(paid, joseph)).status).toBe('declared');
      expect((await c.post(aline.session, `/contributions/${paid.id}/decisions`, { decision: 'witness' }, 200)).status).toBe('confirmed');
      await c.confirm(await c.pay(tontine, 2, aline), joseph);
      const r = await c.remit(tontine, 2, joseph, { method: 'cash', txReference: undefined });
      expect((await c.answer(r.id, marie, { decision: 'confirm' })).cycleStatus).toBe('completed');
    });

    it('un ID de transaction ne sert qu’une fois : cotisations, remises et parts du président confondues', async () => {
      const tontine = await c.started(3, [account()], { presidentFeeBps: 500 });
      const [joseph, marie, paul] = tontine.members;
      await c.payTurn(tontine, 1);
      const paid = await c.pay(tontine, 2, paul);
      await c.confirm(paid, joseph);
      await c.remit(tontine, 2, joseph, { txReference: paid.txReference }, 409);
      await c.remit(tontine, 2, joseph, { txReference: undefined }, 400);
      const r = await c.remit(tontine, 2, joseph);
      const fee = (txReference: string, status: number) =>
        c.post(marie.session, `/groups/${tontine.groupId}/cycles/2/president-fee`, { method: 'mpesa', txReference, offlineId: randomUUID() }, status);
      await fee(r.txReference, 409);
      await c.pay(tontine, 3, marie, { txReference: r.txReference }, 409);
      const ref = txRef();
      // La part se calcule sur la somme entière : 5 % de 40 000
      expect((await fee(ref, 201)).amountMinor).toBe(2000);
      await c.pay(tontine, 3, marie, { txReference: ref }, 409);
    });

    it('la base refuse seule : mauvais montant, mauvais receveur, fin de tour sans confirmation, réponse de l’équipe', async () => {
      const tontine = await c.started(3);
      const [joseph, marie, paul] = tontine.members;
      await c.collect(tontine, 1);
      const turn = (await c.sql('SELECT id FROM cycles WHERE group_id = $1 AND cycle_number = 2', [tontine.groupId])).rows[0].id as string;
      const insert = (amount: number, from: string, to: string) =>
        c.sql(
          `INSERT INTO remittances (group_id, cycle_id, payer_membership_id, receiver_membership_id, amount_minor, method, offline_id)
           VALUES ($1, $2, $3, $4, $5, 'cash', gen_random_uuid())`,
          [tontine.groupId, turn, from, to, amount],
        );
      await expect(insert(40000, joseph.id, marie.id)).rejects.toThrow('attend tous les paiements');
      await c.collect(tontine, 2);
      await expect(insert(39999, joseph.id, marie.id)).rejects.toThrow('40000 attendu');
      await expect(insert(40000, joseph.id, paul.id)).rejects.toThrow('du président au bénéficiaire');
      await expect(c.sql(`UPDATE cycles SET status = 'completed' WHERE id = $1`, [turn])).rejects.toThrow('confirme la remise');

      const r = await c.remit(tontine, 2, joseph);
      const confirmAs = (actor: { type: 'user' | 'staff'; id: string }) =>
        api.db.transaction(actor, (q) => q.query(`UPDATE remittances SET status = 'confirmed', decided_at = now() WHERE id = $1`, [r.id]));
      await expect(confirmAs({ type: 'staff', id: marie.session.userId })).rejects.toThrow('seul le bénéficiaire');
      await expect(confirmAs({ type: 'user', id: joseph.session.userId })).rejects.toThrow('seul le bénéficiaire');
      await expect(c.sql('UPDATE remittances SET amount_minor = 1 WHERE id = $1', [r.id])).rejects.toThrow('ne se modifie pas');
    });
  });

  describe('quand quelque chose ne va pas', () => {
    it('le payeur signale après 48 h sans réponse, pas avant ; le président peut encore confirmer', async () => {
      const tontine = await c.started(3);
      const [joseph, marie, paul] = tontine.members;
      const paid = await c.pay(tontine, 1, paul);
      const report = (who: TestSession, status: number, note = 'Joseph ne répond pas') => c.post(who, `/contributions/${paid.id}/report`, { note }, status);
      await report(paul.session, 409);
      await c.age('contributions', paid.id, 47);
      await report(paul.session, 409);
      await c.age('contributions', paid.id, 2);
      await report(paul.session, 400, ' ');
      await report(marie.session, 403);
      expect((await report(paul.session, 200)).status).toBe('disputed');
      await report(paul.session, 409);
      // Visible du groupe ; le payeur n'est pas mis en cause dans ses déclarations suivantes
      expect((await c.cycle(tontine, 1, marie)).payers.find((p: { membershipId: string }) => p.membershipId === paul.id).status).toBe('disputed');
      const next = await c.pay(tontine, 2, paul);
      const risk = await c.sql('SELECT reasons::text AS reasons FROM contribution_risk WHERE contribution_id = $1', [next.id]);
      expect(risk.rows[0].reasons).not.toContain('payer_disputed_before');
      expect((await c.confirm(paid, joseph)).status).toBe('confirmed');
      await report(paul.session, 409);
    });

    it('remise contestée : motif obligatoire, le tour reste ouvert jusqu’au « J’ai reçu »', async () => {
      const tontine = await c.started(3);
      const [joseph, marie] = tontine.members;
      await c.payTurn(tontine, 1);
      await c.collect(tontine, 2);
      const r = await c.remit(tontine, 2, joseph);
      await c.answer(r.id, marie, { decision: 'dispute' }, 400);
      expect(await c.answer(r.id, marie, { decision: 'dispute', note: 'Rien reçu' })).toMatchObject({ status: 'disputed', note: 'Rien reçu', cycleStatus: null });
      await c.answer(r.id, marie, { decision: 'dispute', note: 'Toujours rien' }, 409);
      expect(await c.cycle(tontine, 2, joseph)).toMatchObject({ status: 'open', remittance: { payment: { status: 'disputed' } } });
      await c.remit(tontine, 2, joseph, {}, 409);
      expect((await c.answer(r.id, marie, { decision: 'confirm' })).cycleStatus).toBe('completed');
    });

    it('remise en retard 48 h après le dernier paiement confirmé', async () => {
      const tontine = await c.started(3);
      const [, marie, paul] = tontine.members;
      await c.payTurn(tontine, 1);
      const turn = (await c.sql('SELECT id FROM cycles WHERE group_id = $1 AND cycle_number = 2', [tontine.groupId])).rows[0].id as string;
      await c.age('cycles', turn, 72);
      // Un membre n'a pas payé : le président attend, il n'est pas en retard
      expect((await c.cycle(tontine, 2, marie)).remittance).toMatchObject({ ready: false, late: false });
      await c.collect(tontine, 2);
      expect((await c.cycle(tontine, 2, marie)).remittance).toMatchObject({ ready: true, late: false, readySince: expect.any(String) });
      await c.sql(
        `UPDATE confirmations SET confirmed_at = confirmed_at - interval '49 hours'
         WHERE contribution_id IN (SELECT id FROM contributions WHERE cycle_id = $1)`,
        [turn],
      );
      expect((await c.cycle(tontine, 2, marie)).remittance.late).toBe(true);
      // Un retard du président ne touche pas le score de celui qui a payé à temps
      const scores = await c.get(paul.session, `/groups/${tontine.groupId}/scores`);
      expect(JSON.stringify(scores)).toContain('"late":0');
    });

    it('compte du président bloqué : ses numéros disparaissent, plus de paiement dessus', async () => {
      const tontine = await c.started(3);
      const [joseph, , paul] = tontine.members;
      const id = (await c.get(paul.session, `/groups/${tontine.groupId}`)).collectionAccounts[0].id;
      await c.sql(`UPDATE users SET is_blocked = true, blocked_reason = 'Essai' WHERE id = $1`, [joseph.session.userId]);
      expect((await c.get(paul.session, `/groups/${tontine.groupId}`)).collectionAccounts).toEqual([]);
      await c.pay(tontine, 1, paul, { collectionAccountId: id, method: 'mpesa' }, 409);
    });

    it('à deux, la remise déclarée compte comme un paiement : ni suppression, ni changement de bénéficiaire', async () => {
      const tontine = await c.started(2);
      const [joseph] = tontine.members;
      await c.payTurn(tontine, 1);
      // Tour 2 : personne d'autre à attendre, Joseph remet sa seule part
      expect((await c.remit(tontine, 2, joseph)).amountMinor).toBe(20000);
      await c.post(joseph.session, `/groups/${tontine.groupId}/delete`, {}, 409);
      await expect(
        c.sql('UPDATE cycles SET beneficiary_membership_id = $2 WHERE group_id = $1 AND cycle_number = 2', [tontine.groupId, joseph.id]),
      ).rejects.toThrow('déjà remise');
    });
  });

  it('reçu : reçu par le président, pour le tour de Marie, sans numéro des autres', async () => {
    const tontine = await c.started(3);
    const [joseph, , paul] = tontine.members;
    await c.payTurn(tontine, 1);
    const paid = await c.pay(tontine, 2, paul);
    await c.confirm(paid, joseph);
    const receipt = await c.get(paul.session, `/contributions/${paid.id}/receipt`);
    expect(receipt).toMatchObject({ receivedBy: { fullName: 'Joseph' }, beneficiary: { fullName: 'Marie', phone: null }, payer: { fullName: 'Paul', phone: expect.any(String) } });
  });

  it('une tontine en paiement direct ne change pas : numéros visibles, bénéficiaire payé, aucune remise', async () => {
    const t = new Tontines(api);
    const tontine = await t.started(await c.people(3));
    const [, marie, paul] = tontine.members;
    await t.payTurn(tontine, 1);
    const group = await c.get(paul.session, `/groups/${tontine.groupId}`);
    expect(group).toMatchObject({ payoutMode: 'direct_to_beneficiary', collectionAccounts: [], collectionProposal: null });
    expect(group.members.every((m: { phone: string | null }) => m.phone !== null)).toBe(true);
    expect(await c.cycle(tontine, 2, paul)).toMatchObject({ remittance: null, receiverMembershipId: marie.id });
    await c.pay(tontine, 2, paul, { method: 'mpesa', collectionAccountId: randomUUID() }, 400);
    await c.remit(tontine, 2, tontine.members[0], {}, 409);
    const id = await t.declare(tontine.groupId, 2, paul);
    await c.age('contributions', id, 72);
    await c.post(paul.session, `/contributions/${id}/report`, { note: 'Pas de réponse' }, 409);
    await t.decide(id, marie, 'confirm');
  });
});
