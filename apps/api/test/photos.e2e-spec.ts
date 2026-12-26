import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newDevice, newPhone, TestApi, TINY_PNG, type TestSession } from './helpers.js';

const auth = (s: TestSession) => ({ Authorization: `Bearer ${s.accessToken}` });
// L'API n'efface jamais une ligne : seul le propriétaire de la base de test le peut
const ADMIN_URL = (
  process.env.TEST_ADMIN_DATABASE_URL ?? 'postgres://postgres:postgres_dev@127.0.0.1:5432/postgres'
).replace(/\/[^/]*$/, '/mchango_test');
const GROUP = {
  name: 'Likelemba photo', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: '2099-01-01',
};

describe('Photo de profil', () => {
  let api: TestApi;
  let neema: TestSession;
  let jean: TestSession;
  let other: TestSession;
  let groupId: string;
  let code: string;

  beforeAll(async () => {
    api = await TestApi.start();
    const join = async (name: string) => (await api.signUp(newPhone(), newDevice(), name, false)).session;
    neema = await join('Maman Neema');
    jean = await join('Papa Jean');
    other = await join('Inconnu');
  });
  afterAll(() => api.close());

  it('sans photo, on ne crée pas de tontine ; avec photo, oui', async () => {
    const me = await api.http().get('/me').set(auth(neema)).expect(200);
    expect(me.body.photo).toBeNull();
    const refused = await api.http().post('/groups').set(auth(neema)).send(GROUP).expect(409);
    expect(refused.body.message).toBe('Ajoutez votre photo pour participer à une tontine.');

    const added = await api.addPhoto(neema);
    expect(added.body.photo).toMatch(new RegExp(`^/users/${neema.userId}/photo\\?v=[0-9a-f]{12}$`));
    const group = await api.http().post('/groups').set(auth(neema)).send(GROUP).expect(201);
    groupId = group.body.id;
    const invitation = await api.http().post(`/groups/${groupId}/invitations`).set(auth(neema)).send({}).expect(201);
    code = invitation.body.code;
  });

  it('sans photo, on ne rejoint pas', async () => {
    await api.http().post('/groups/join').set(auth(jean)).send({ code, acceptRules: true }).expect(409);
    await api.addPhoto(jean);
    await api.http().post('/groups/join').set(auth(jean)).send({ code, acceptRules: true }).expect(200);
  });

  it('les membres du groupe se voient, les autres non', async () => {
    const group = await api.http().get(`/groups/${groupId}`).set(auth(jean)).expect(200);
    const url = group.body.members.find((m: { userId: string }) => m.userId === neema.userId).photo as string;
    const photo = await api.http().get(url).set(auth(jean)).expect(200);
    expect(photo.headers['content-type']).toBe('image/png');
    expect(photo.headers['cache-control']).toContain('private');
    expect(Buffer.from(photo.body as Buffer).equals(TINY_PNG)).toBe(true);
    await api.http().get(url).set(auth(other)).expect(404);
    await api.http().get(url).expect(401);
  });

  it('un membre repris sans photo ne peut pas signer', async () => {
    const before = await api.http().get(`/groups/${groupId}`).set(auth(neema)).expect(200);
    const membershipIds = before.body.members.map((m: { membershipId: string }) => m.membershipId);
    await api.http().put(`/groups/${groupId}/turn-order`).set(auth(neema)).send({ membershipIds }).expect(200);
    const { body } = await api.http().get(`/groups/${groupId}`).set(auth(neema)).expect(200);
    // Un compte d'avant la règle : membre, mais sans photo
    const db = new pg.Client({ connectionString: ADMIN_URL });
    await db.connect();
    await db.query('DELETE FROM user_photos WHERE user_id = $1', [jean.userId]);
    await db.end();
    const sign = () => api.http().post(`/groups/${groupId}/sign`).set(auth(jean)).send({ termsHash: body.terms.hash });
    await sign().expect(409);
    await api.addPhoto(jean);
    await sign().expect(200);
  });

  it('refuse ce qui n’est pas une photo, ou trop lourd', async () => {
    const send = (type: string, bytes: Buffer) => api.http().post('/me/photo').set({ ...auth(neema), 'Content-Type': type }).send(bytes);
    await send('image/jpeg', Buffer.from('<script>')).expect(400);
    await send('image/svg+xml', Buffer.from('<svg/>')).expect(400);
    await send('image/png', Buffer.alloc(700_000)).expect(413);
    await api.http().post('/me/photo').send(TINY_PNG).expect(401);
  });
});
