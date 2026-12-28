import { SMS_SENDER } from '../src/infra/sms.js';
import { TestApi, type TestSession } from './helpers.js';
import { auth, day, Tontines } from './tontines.js';

// Supprimer une tontine (spec/suppression.md)
describe('Supprimer une tontine (e2e)', { timeout: 20_000 }, () => {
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
  const remove = (who: TestSession, groupId: string, status = 200) => post(who, `/groups/${groupId}/delete`, {}, status);
  const row = async (groupId: string) =>
    (await api.db.query<{ status: string }>('SELECT status FROM groups WHERE id = $1', [groupId])).rows[0];
  const people = async () => [await t.signUp('Mama Furaha'), await t.signUp('Papa Jean'), await t.signUp('Mama Neema')];
  const draft = async (president: TestSession) =>
    (await post(president, '/groups', { name: 'Essai', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: day(3) }, 201)).id as string;

  it('en préparation : elle disparaît pour tous, le code ne marche plus, les autres reçoivent un SMS', async () => {
    const [president, jean, neema] = await people();
    const id = await draft(president);
    const { code } = await post(president, `/groups/${id}/invitations`, {}, 201);
    await post(jean, '/groups/join', { code, acceptRules: true }, 200);
    expect((await get(president, `/groups/${id}`)).canDelete).toBe(true);
    expect((await get(jean, `/groups/${id}`)).canDelete).toBe(false);

    const before = api.sms.sent.length;
    expect(await remove(president, id)).toEqual({ deleted: true });

    expect(await get(president, '/groups')).toEqual([]);
    await get(jean, `/groups/${id}`, 404);
    await post(neema, '/groups/preview', { code }, 404);
    await post(neema, '/groups/join', { code, acceptRules: true }, 404);
    const sent = api.sms.sent.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0].message).toContain('Essai');
    // Déjà supprimée : elle n'existe plus pour personne
    await remove(president, id, 404);
  });

  it("démarrée sans paiement : tours annulés, rien n'est effacé, le journal reste intact", async () => {
    const all = await people();
    const { groupId } = await t.started(all);
    await remove(all[0], groupId);

    expect((await row(groupId)).status).toBe('deleted');
    const cycles = await api.db.query<{ status: string }>('SELECT status FROM cycles WHERE group_id = $1', [groupId]);
    expect(cycles.rows.map((c) => c.status)).toEqual(['cancelled', 'cancelled', 'cancelled']);
    const log = await api.db.query<{ actor_id: string; payload: string }>(
      `SELECT actor_id, payload FROM audit_log WHERE group_id = $1 AND action = 'group.deleted'`,
      [groupId],
    );
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0].actor_id).toBe(all[0].userId);
    const payload = typeof log.rows[0].payload === 'string' ? JSON.parse(log.rows[0].payload) : log.rows[0].payload;
    expect(payload).toMatchObject({ status_before: 'active', members: 3 });
    await get(all[1], `/groups/${groupId}/cycles`, 404);
  });

  it('refus : membre, étranger, paiement déclaré ; un paiement rejeté ne bloque pas', async () => {
    const all = await people();
    const { groupId, members } = await t.started(all);
    await remove(all[1], groupId, 403);
    await remove(await t.signUp('Papa Paul'), groupId, 404);

    const paid = await t.declare(groupId, 1, members[1]);
    expect((await remove(all[0], groupId, 409)).message).toContain('paiements');
    expect((await get(all[0], `/groups/${groupId}`)).canDelete).toBe(false);
    expect((await row(groupId)).status).toBe('active');

    await api.db.transaction({ type: 'system' }, (q) => q.query(`UPDATE contributions SET status = 'rejected' WHERE id = $1`, [paid]));
    expect((await get(all[0], `/groups/${groupId}`)).canDelete).toBe(true);
    await remove(all[0], groupId);
  });

  it('refus : suspendue par l’équipe, ou terminée', async () => {
    const all = await people();
    for (const status of ['suspended', 'closed']) {
      const { groupId } = await t.started(all, { name: status });
      await api.db.transaction({ type: 'system' }, (q) => q.query('UPDATE groups SET status = $2::group_status WHERE id = $1', [groupId, status]));
      await remove(all[0], groupId, 409);
      expect((await row(groupId)).status).toBe(status);
    }
  });

  it('supprimer une relance rend la tontine terminée relançable', async () => {
    const all = await people();
    const { groupId } = await t.started(all);
    await api.db.transaction({ type: 'system' }, (q) => q.query(`UPDATE groups SET status = 'closed' WHERE id = $1`, [groupId]));
    const next = await post(all[0], `/groups/${groupId}/relaunch`, { startDate: day(3) }, 201);
    await post(all[0], `/groups/${groupId}/relaunch`, { startDate: day(3) }, 409);
    await remove(all[0], next.id);
    expect(await get(all[0], `/groups/${groupId}`)).toMatchObject({ relaunched: false, nextGroupId: null });
    await post(all[0], `/groups/${groupId}/relaunch`, { startDate: day(3) }, 201);
  });

  it('un paiement et une suppression en même temps : un seul passe', async () => {
    const all = await people();
    const { groupId, members } = await t.started(all);
    const [declared, deleted] = await Promise.all([
      t.declare(groupId, 1, members[1]).then(() => true, () => false),
      api.http().post(`/groups/${groupId}/delete`).set(auth(all[0])).send({}),
    ]);
    expect(declared).toBe(deleted.status !== 200);
    expect((await row(groupId)).status).toBe(declared ? 'active' : 'deleted');
  });
});

describe('Supprimer une tontine : SMS en panne (e2e)', () => {
  it("n'annule pas la suppression", async () => {
    let down = false;
    const sent: { phone: string; message: string }[] = [];
    const sender = {
      sent,
      send: async (phone: string, message: string) => {
        if (down) throw new Error('panne');
        sent.push({ phone, message });
      },
    };
    const api = await TestApi.start([{ provide: SMS_SENDER, useValue: sender }]);
    try {
      const t = new Tontines(api);
      const all = [await t.signUp('Mama Furaha'), await t.signUp('Papa Jean')];
      const { groupId } = await t.started(all);
      down = true;
      await api.http().post(`/groups/${groupId}/delete`).set(auth(all[0])).send({}).expect(200);
      const { rows } = await api.db.query<{ status: string }>(`SELECT status FROM notifications WHERE template = 'group_deleted' AND user_id = $1`, [all[1].userId]);
      expect(rows).toEqual([{ status: 'failed' }]);
    } finally {
      await api.close();
    }
  });
});
