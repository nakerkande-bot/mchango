import { randomInt, randomUUID } from 'node:crypto';
import pg from 'pg';
import { StaffAuthService, type StaffRole } from '../src/admin/staff-auth.service.js';
import { totpCode } from '../src/admin/totp.js';
import { TEST_DB } from './global-setup.js';
import { TestApi, type TestSession } from './helpers.js';

// Back-office du commerce : boutiques, zones, offres, factures, rôle « Commerce ».

const ADMIN_URL = (
  process.env.TEST_ADMIN_DATABASE_URL ?? 'postgres://postgres:postgres_dev@127.0.0.1:5432/postgres'
).replace(/\/[^/]*$/, `/${TEST_DB}`);

interface Staff {
  token: string;
  id: string;
}

describe('Back-office du commerce (e2e)', () => {
  let api: TestApi;
  let db: pg.Client;
  const http = () => api.http();
  const as = (s: Staff) => ({ Authorization: `Bearer ${s.token}` });

  async function staff(role: StaffRole): Promise<Staff> {
    const created = await api.app
      .get(StaffAuthService)
      .create(null, { email: `${role}-${randomUUID().slice(0, 8)}@mchango.test`, fullName: `Agent ${role}`, role });
    const res = await http()
      .post('/admin/auth/login')
      .send({ email: created.email, password: created.temporaryPassword, code: totpCode(created.totpSecret) })
      .expect(200);
    return { token: res.body.token, id: created.id };
  }

  let admin: Staff;
  let commerce: Staff;
  let finance: Staff;
  let support: Staff;
  let owner: TestSession;
  let buyer: TestSession;

  beforeAll(async () => {
    api = await TestApi.start();
    db = new pg.Client({ connectionString: ADMIN_URL });
    await db.connect();
    [admin, commerce, finance, support] = await Promise.all([
      staff('super_admin'),
      staff('commerce'),
      staff('finance'),
      staff('support'),
    ]);
    owner = (await api.signUp(undefined, undefined, 'Papa Nyota')).session;
    buyer = (await api.signUp(undefined, undefined, 'Aline Nzambe')).session;
  });

  afterAll(async () => {
    await db.end();
    await api.close();
  });

  const zoneBody = () => ({ city: 'Lubumbashi', commune: `Kampemba ${randomUUID().slice(0, 6)}` });

  it('zones : le rôle Commerce les gère, le support ne peut pas', async () => {
    await http().post('/admin/commerce/zones').set(as(support)).send(zoneBody()).expect(403);
    const body = zoneBody();
    const created = await http().post('/admin/commerce/zones').set(as(commerce)).send(body).expect(201);
    await http().post('/admin/commerce/zones').set(as(commerce)).send(body).expect(409);
    const list = await http().get('/admin/commerce/zones').set(as(admin)).expect(200);
    expect(list.body).toContainEqual(expect.objectContaining({ id: created.body.id, commune: body.commune, isActive: true }));
    await http().post(`/admin/commerce/zones/${created.body.id}/active`).set(as(commerce)).send({ active: false }).expect(200);
  });

  it('le rôle Commerce ne voit que le commerce', async () => {
    await http().get('/admin/commerce/dashboard').set(as(commerce)).expect(200);
    await http().get('/admin/users').set(as(commerce)).expect(403);
    await http().get('/admin/groups').set(as(commerce)).expect(403);
    await http().get('/admin/audit').set(as(commerce)).expect(403);
    await http().get('/admin/me').set(as(commerce)).expect(200);
  });

  it('boutique : création, activation, commission réservée à la finance, personnes autorisées', async () => {
    const zone = (await http().post('/admin/commerce/zones').set(as(commerce)).send(zoneBody()).expect(201)).body.id;
    const input = { name: 'Boutique Nyota', zoneId: zone, address: 'Av. Kinzazi 12', phone: '+243810000111', commissionBps: 300 };

    await http().post('/admin/commerce/merchants').set(as(support)).send(input).expect(403);
    await http().post('/admin/commerce/merchants').set(as(commerce)).send({ ...input, phone: '0810000111' }).expect(400);
    const m = (await http().post('/admin/commerce/merchants').set(as(commerce)).send(input).expect(201)).body.id as string;

    const fresh = await http().get(`/admin/commerce/merchants/${m}`).set(as(commerce)).expect(200);
    expect(fresh.body).toMatchObject({ name: 'Boutique Nyota', status: 'pending', commissionBps: 300, members: [] });

    await http().post(`/admin/commerce/merchants/${m}/status`).set(as(commerce)).send({ status: 'active' }).expect(200);
    await http().post(`/admin/commerce/merchants/${m}/status`).set(as(commerce)).send({ status: 'active' }).expect(409);
    // Suspendre demande un motif
    await http().post(`/admin/commerce/merchants/${m}/status`).set(as(commerce)).send({ status: 'suspended' }).expect(400);

    // Commission : finance et super admin seulement
    await http().post(`/admin/commerce/merchants/${m}/commission`).set(as(commerce)).send({ commissionBps: 100 }).expect(403);
    await http().post(`/admin/commerce/merchants/${m}/commission`).set(as(finance)).send({ commissionBps: 1500 }).expect(400);
    await http().post(`/admin/commerce/merchants/${m}/commission`).set(as(finance)).send({ commissionBps: 250 }).expect(200);

    // Personnes autorisées : le numéro doit être celui d'un compte existant
    const ownerPhone = (await db.query<{ phone: string }>('SELECT phone FROM users WHERE id = $1', [owner.userId])).rows[0].phone;
    await http().post(`/admin/commerce/merchants/${m}/members`).set(as(commerce)).send({ phone: '+243999999999', role: 'owner' }).expect(404);
    await http().post(`/admin/commerce/merchants/${m}/members`).set(as(commerce)).send({ phone: ownerPhone, role: 'owner' }).expect(201);
    const detail = await http().get(`/admin/commerce/merchants/${m}`).set(as(admin)).expect(200);
    expect(detail.body.commissionBps).toBe(250);
    expect(detail.body.members).toEqual([expect.objectContaining({ role: 'owner', removedAt: null })]);
    // La finance voit les numéros masqués
    const masked = await http().get(`/admin/commerce/merchants/${m}`).set(as(finance)).expect(200);
    expect(masked.body.members[0].phone).toContain('***');
    // Jamais de boutique sans personne autorisée
    await http().post(`/admin/commerce/merchants/${m}/members/${detail.body.members[0].id}/remove`).set(as(commerce)).expect(409);

    // Les actions de l'équipe sont attribuées à l'équipe dans le journal
    const log = await db.query(
      `SELECT DISTINCT actor_type FROM audit_log WHERE action IN ('merchants.insert', 'merchants.update')`,
    );
    expect(log.rows.map((r) => r.actor_type)).toContain('staff');
  });

  it('offre : annulation avec motif, réservations annulées', async () => {
    const { offerId, merchantId } = await seedOffer({ status: 'open', ordersStatus: 'reserved' });
    await http().post(`/admin/commerce/offers/${offerId}/cancel`).set(as(support)).send({ reason: 'Prix erroné' }).expect(403);
    await http().post(`/admin/commerce/offers/${offerId}/cancel`).set(as(commerce)).send({ reason: '' }).expect(400);
    const done = await http().post(`/admin/commerce/offers/${offerId}/cancel`).set(as(commerce)).send({ reason: 'Prix erroné' }).expect(200);
    expect(done.body).toMatchObject({ ok: true, ordersCancelled: 1 });
    await http().post(`/admin/commerce/offers/${offerId}/cancel`).set(as(commerce)).send({ reason: 'Encore' }).expect(409);
    const detail = await http().get(`/admin/commerce/offers/${offerId}`).set(as(commerce)).expect(200);
    expect(detail.body.status).toBe('cancelled');
    expect(detail.body.orders[0].status).toBe('cancelled');
    expect(merchantId).toBeTruthy();
  });

  it('factures : un mois terminé, commission sur les retraits, jamais de doublon, réglée une fois', async () => {
    const { merchantId } = await seedOffer({ status: 'fulfilled', ordersStatus: 'picked_up', pickedUpDaysAgo: 40, commissionBps: 300 });
    const month = (await db.query<{ m: string }>(
      `SELECT to_char((now() AT TIME ZONE 'Africa/Lubumbashi') - interval '40 days', 'YYYY-MM') AS m`,
    )).rows[0].m;
    const current = (await db.query<{ m: string }>(`SELECT to_char(now() AT TIME ZONE 'Africa/Lubumbashi', 'YYYY-MM') AS m`)).rows[0].m;

    await http().post('/admin/commerce/invoices/generate').set(as(commerce)).send({ month }).expect(403);
    await http().post('/admin/commerce/invoices/generate').set(as(finance)).send({ month: current }).expect(400);
    await http().post('/admin/commerce/invoices/generate').set(as(finance)).send({ month: '2026-13' }).expect(400);
    const first = await http().post('/admin/commerce/invoices/generate').set(as(finance)).send({ month }).expect(200);
    expect(first.body.created).toBeGreaterThanOrEqual(1);
    const second = await http().post('/admin/commerce/invoices/generate').set(as(finance)).send({ month }).expect(200);
    expect(second.body.created).toBe(0);

    const list = (await http().get(`/admin/commerce/invoices?month=${month}`).set(as(finance)).expect(200)).body as {
      id: string;
      merchantId: string;
      baseMinor: number;
      commissionBps: number;
      commissionMinor: number;
      status: string;
    }[];
    const mine = list.find((i) => i.merchantId === merchantId)!;
    // 2 sacs à 54 000 FC : 108 000 FC de ventes, 3 % = 3 240 FC
    expect(mine).toMatchObject({ baseMinor: 108000, commissionBps: 300, commissionMinor: 3240, status: 'issued' });

    // Une facture émise ne change plus de montant (garde de la base)
    await expect(db.query(`UPDATE merchant_invoices SET commission_minor = 1 WHERE id = $1`, [mine.id])).rejects.toThrow(/ne se modifie pas/);

    await http().post(`/admin/commerce/invoices/${mine.id}/settle`).set(as(commerce)).send({ status: 'paid' }).expect(403);
    await http().post(`/admin/commerce/invoices/${mine.id}/settle`).set(as(finance)).send({ status: 'void', note: '' }).expect(400);
    await http().post(`/admin/commerce/invoices/${mine.id}/settle`).set(as(finance)).send({ status: 'paid', note: 'M-Pesa QF12AB34' }).expect(200);
    await http().post(`/admin/commerce/invoices/${mine.id}/settle`).set(as(finance)).send({ status: 'void', note: 'Erreur' }).expect(409);

    const csv = await http().get(`/admin/commerce/export?kind=invoices&month=${month}`).set(as(finance)).expect(200);
    expect(csv.text).toContain('Boutique');
    expect(csv.text).toContain('3240');
    await http().get(`/admin/commerce/export?kind=invoices&month=${month}`).set(as(support)).expect(403);
  });

  it('rapport, alertes et recherche répondent', async () => {
    const report = await http().get('/admin/commerce/report?days=90').set(as(admin)).expect(200);
    expect(report.body).toMatchObject({ days: 90, offers: expect.any(Object), pickups: expect.any(Object) });
    const alerts = await http().get('/admin/commerce/alerts').set(as(admin)).expect(200);
    expect(alerts.body).toEqual(
      expect.objectContaining({ endingBelow: expect.any(Array), inactive: expect.any(Array), unpaid: expect.any(Array) }),
    );
    const found = await http().get('/admin/commerce/search?q=Nyota').set(as(commerce)).expect(200);
    expect(found.body.merchants.length).toBeGreaterThan(0);
    // Le rôle Commerce ne trouve ni membres ni tontines
    expect(found.body.users).toEqual([]);
    expect(found.body.groups).toEqual([]);
    const dashboard = await http().get('/admin/commerce/dashboard').set(as(admin)).expect(200);
    expect(dashboard.body).toMatchObject({ activeMerchants: expect.any(Number), monthVolume: expect.any(Array) });
  });

  /**
   * Pose directement en base (sans déclencheurs) une boutique, une offre et une commande :
   * les règles de la base sont testées ailleurs (tests/005_achats.sql), ici on teste l'administration.
   */
  async function seedOffer(opts: {
    status: 'open' | 'fulfilled';
    ordersStatus: 'reserved' | 'picked_up';
    pickedUpDaysAgo?: number;
    commissionBps?: number;
  }) {
    const zone = randomUUID();
    const merchantId = randomUUID();
    const memberId = randomUUID();
    const offerId = randomUUID();
    const orderId = randomUUID();
    await db.query(`SET session_replication_role = replica`);
    try {
      await db.query(`INSERT INTO pickup_zones (id, city, commune) VALUES ($1, 'Kinshasa', $2)`, [zone, `Matete ${zone.slice(0, 8)}`]);
      await db.query(
        `INSERT INTO merchants (id, name, zone_id, address, phone, status, commission_bps)
         VALUES ($1, $2, $3, 'Av. Kinzazi 12', $4, 'active', $5)`,
        [merchantId, `Boutique ${merchantId.slice(0, 6)}`, zone, `+2438${randomInt(10_000_000, 99_999_999)}`, opts.commissionBps ?? 300],
      );
      await db.query(`INSERT INTO merchant_members (id, merchant_id, user_id, role) VALUES ($1, $2, $3, 'owner')`, [memberId, merchantId, owner.userId]);
      const closed = opts.status === 'fulfilled';
      await db.query(
        `INSERT INTO offers (id, merchant_id, created_by_member_id, title, unit_label, regular_price_minor, ends_at,
                             pickup_window_hours, status, final_unit_price_minor, closed_at)
         VALUES ($1, $2, $3, 'Riz', 'sac de 25 kg', 60000, now() + interval '3 days', 72, $4, $5, $6)`,
        [offerId, merchantId, memberId, opts.status, closed ? 54000 : null, closed ? new Date(Date.now() - 41 * 86_400_000) : null],
      );
      await db.query(`INSERT INTO offer_tiers (offer_id, min_quantity, unit_price_minor) VALUES ($1, 1, 54000)`, [offerId]);
      await db.query(
        `INSERT INTO orders (id, offer_id, merchant_id, buyer_user_id, quantity, pickup_name, status, pickup_code, offline_id)
         VALUES ($1, $2, $3, $4, 2, 'Aline Nzambe', $5, $6, $7)`,
        [orderId, offerId, merchantId, buyer.userId, opts.ordersStatus, opts.ordersStatus === 'picked_up' ? 'MC-4832' : null, randomUUID()],
      );
      if (opts.ordersStatus === 'picked_up') {
        await db.query(
          `INSERT INTO pickups (order_id, merchant_id, confirmed_by_member_id, picked_up_at)
           VALUES ($1, $2, $3, now() - make_interval(days => $4))`,
          [orderId, merchantId, memberId, opts.pickedUpDaysAgo ?? 0],
        );
      }
    } finally {
      await db.query(`SET session_replication_role = DEFAULT`);
    }
    return { merchantId, offerId, orderId };
  }
});
