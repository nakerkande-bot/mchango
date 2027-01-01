import { randomUUID } from 'node:crypto';
import { StaffAuthService, type StaffRole } from '../src/admin/staff-auth.service.js';
import { totpCode } from '../src/admin/totp.js';
import { TestApi } from './helpers.js';
import { account, CollectorTontines } from './president-collector.js';

/** Reçu de la remise, et litige de remise vu par l'équipe (spec/president-collecteur.md). */
describe('Reçu et litige de la remise (e2e)', () => {
  let api: TestApi;
  let c: CollectorTontines;

  beforeAll(async () => {
    api = await TestApi.start();
    c = new CollectorTontines(api);
  });
  afterAll(() => api.close());

  async function staff(role: StaffRole) {
    const made = await api.app.get(StaffAuthService).create(null, { email: `${role}-${randomUUID().slice(0, 8)}@mchango.test`, fullName: `Agent ${role}`, role });
    const login = { email: made.email, password: made.temporaryPassword, code: totpCode(made.totpSecret) };
    const { token } = (await api.http().post('/admin/auth/login').send(login).expect(200)).body;
    const as = { Authorization: `Bearer ${token}` };
    return {
      get: async (path: string) => (await api.http().get(path).set(as).expect(200)),
      decide: (id: string, decision: string, status: number) =>
        api.http().post(`/admin/disputes/${id}/decide`).set(as).send({ decision, note: 'Nous avons appelé les deux personnes' }).expect(status),
    };
  }

  /** Trois membres, tour 2 : Joseph dit avoir remis la somme à Marie. */
  async function remitted(overrides: object = {}) {
    const tontine = await c.started(3, [account()], overrides);
    await c.payTurn(tontine, 1);
    await c.collect(tontine, 2);
    return { tontine, remittance: await c.remit(tontine, 2, tontine.members[0]) };
  }

  it('reçu : seulement après « J’ai reçu », pour les membres, sans le numéro des autres', async () => {
    const { tontine, remittance } = await remitted();
    const [joseph, marie, paul] = tontine.members;
    const path = `/remittances/${remittance.id}/receipt`;
    await c.get(marie.session, path, 409);
    await c.answer(remittance.id, marie, { decision: 'dispute', note: 'Rien reçu' });
    await c.get(marie.session, path, 409);
    await c.answer(remittance.id, marie, { decision: 'confirm' });

    const receipt = await c.get(marie.session, path);
    expect(receipt).toMatchObject({
      receiptNumber: expect.stringMatching(/^MCH-\d{8}$/), cycleNumber: 2, amountMinor: 40000, txReference: remittance.txReference,
      payer: { fullName: 'Joseph', phone: null }, receivedBy: { fullName: 'Marie' }, beneficiary: { fullName: 'Marie', phone: expect.any(String) },
    });
    expect((await c.get(joseph.session, path)).beneficiary.phone).toBeNull();
    expect(await c.get(paul.session, path)).toMatchObject({ payer: { phone: null }, beneficiary: { phone: null } });
    const [stranger] = await c.people(1);
    await c.get(stranger, path, 404);
    await c.get(marie.session, `/remittances/${randomUUID()}/receipt`, 404);

    // Le QR code renvoie à l'événement qui a confirmé, avec le même numéro dans le journal
    const { events } = await c.get(marie.session, `/groups/${tontine.groupId}/history`);
    const event = events.find((e: { seq: number | string }) => Number(e.seq) === receipt.audit.seq);
    expect(event).toMatchObject({ action: 'remittances.update', hash: receipt.audit.hash });
    expect(`MCH-${String(JSON.parse(event.payload).receipt_number).padStart(8, '0')}`).toBe(receipt.receiptNumber);
    expect(receipt.qrPayload).toBe(`MCHANGO1|${receipt.receiptNumber}|${remittance.id}|${tontine.groupId}|${receipt.audit.seq}|${receipt.audit.hash}`);
  });

  it('tontine « Travailleurs » : le reçu se trouve dans le journal commun', async () => {
    const { tontine, remittance } = await remitted({ category: 'workers', payday: 28, paydayShift: 'before', frequency: 'monthly' });
    await c.answer(remittance.id, tontine.members[1], { decision: 'confirm' });
    expect((await c.get(tontine.members[2].session, `/remittances/${remittance.id}/receipt`)).audit.chainId).toBe(`group:${tontine.groupId}`);
  });

  it('litige : l’équipe le voit et donne un avis ; elle ne rejette ni ne confirme ; le bénéficiaire le termine', async () => {
    const { tontine, remittance } = await remitted();
    const [joseph, marie] = tontine.members;
    const compliance = await staff('compliance');
    const list = async (status: string) =>
      (await compliance.get(`/admin/disputes?status=${status}`)).body.filter((d: { payment: { id: string } }) => d.payment.id === remittance.id);
    expect(await list('open')).toEqual([]);

    await c.answer(remittance.id, marie, { decision: 'dispute', note: 'Rien sur mon compte' });
    const [dispute] = await list('open');
    expect(dispute).toMatchObject({
      kind: 'remittance', reason: 'Rien sur mon compte', openedBy: 'Marie', group: { id: tontine.groupId, cycleNumber: 2 },
      payment: { status: 'disputed', amountMinor: 40000, txReference: remittance.txReference }, payer: { fullName: 'Joseph' }, receiver: { fullName: 'Marie' },
    });
    const groups = (await compliance.get('/admin/groups?q=')).body;
    expect(groups.find((g: { id: string }) => g.id === tontine.groupId).openDisputes).toBe(1);
    expect((await compliance.get('/admin/export?kind=disputes')).text).toContain('Remise du président');

    await (await staff('support')).decide(dispute.id, 'note', 403);
    await compliance.decide(dispute.id, 'reject', 409);
    await compliance.decide(dispute.id, 'confirm', 400);
    await compliance.decide(dispute.id, 'note', 200);
    expect((await list('open'))[0].resolutionNote).toContain('appelé les deux personnes');
    expect((await c.cycle(tontine, 2, joseph)).remittance.payment.status).toBe('disputed');
    // La base refuse seule un rejet
    await expect(c.sql(`UPDATE disputes SET status = 'resolved_rejected' WHERE id = $1`, [dispute.id])).rejects.toThrow('disputes_remittance_not_rejected');

    await c.answer(remittance.id, marie, { decision: 'confirm' });
    expect(await list('open')).toEqual([]);
    expect((await list('resolved_confirmed'))[0].resolvedAt).not.toBeNull();
    await compliance.decide(dispute.id, 'note', 409);
    const history = JSON.stringify(await c.get(marie.session, `/groups/${tontine.groupId}/history`));
    for (const action of ['disputes.insert', 'disputes.update', 'staff.dispute_note']) expect(history).toContain(action);
  });
});
