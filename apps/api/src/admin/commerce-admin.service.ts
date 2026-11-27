import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import { rows, toApi } from '../purchases/sql.js';
import { toCsv } from './csv.js';
import { maskPhone } from './admin.service.js';
import { SEES_PHONE_NUMBERS } from './staff.guard.js';
import type { StaffMember } from './staff-auth.service.js';

const DRC_DAY = (col: string) => `(${col} AT TIME ZONE 'Africa/Lubumbashi')::date`;
const PAGE = 50;

/** Montant pour un export : 20000 (FC) ou 20.50 ($). */
const amount = (minor: number, currency: string) => (currency === 'USD' ? (minor / 100).toFixed(2) : String(minor));

export type CommerceExport = 'orders' | 'pickups' | 'invoices' | 'offers';

/**
 * Back-office du commerce : boutiques, zones, offres, commandes, factures mensuelles.
 * Mchango ne touche jamais l'argent des achats : la facture est la commission due par la boutique,
 * calculée sur les retraits confirmés. Toute écriture est attribuée à l'équipe dans le journal.
 */
@Injectable()
export class CommerceAdminService {
  constructor(private readonly db: Db) {}

  private phone(staff: StaffMember, phone: string) {
    return SEES_PHONE_NUMBERS.includes(staff.role) ? phone : maskPhone(phone);
  }

  private async journal(staff: StaffMember, action: string, payload: object, q = this.db) {
    await appendAudit(q, { groupId: null, actor: { type: 'staff', id: staff.id }, action, payload });
  }

  // ---------- Tableau de bord ----------

  async dashboard() {
    const [counts] = await rows(
      this.db,
      `SELECT
         (SELECT count(*) FROM offers WHERE status = 'open' AND ends_at > now())::int AS open_offers,
         (SELECT count(*) FROM offers WHERE status = 'draft')::int AS draft_offers,
         (SELECT count(*) FROM merchants WHERE status = 'active')::int AS active_merchants,
         (SELECT count(*) FROM merchants WHERE status = 'pending')::int AS pending_merchants,
         (SELECT coalesce(sum(o.quantity), 0) FROM orders o JOIN offers f ON f.id = o.offer_id
            WHERE f.status = 'open' AND o.status = 'reserved')::int AS reserved_units,
         (SELECT count(*) FROM orders WHERE status = 'reserved' AND created_at > now() - interval '7 days')::int AS new_reservations_7d,
         (SELECT count(*) FROM pickups WHERE ${DRC_DAY('picked_up_at')} = ${DRC_DAY('now()')})::int AS pickups_today,
         (SELECT count(*) FROM orders WHERE status IN ('ready', 'paid'))::int AS awaiting_pickup,
         (SELECT count(*) FROM orders WHERE status = 'expired' AND created_at > now() - interval '30 days')::int AS no_shows_30d,
         (SELECT count(*) FROM merchant_invoices WHERE status = 'issued')::int AS invoices_unpaid`,
    );
    const volume = await rows(
      this.db,
      `SELECT f.currency, count(*)::int AS orders, sum(o.quantity * f.final_unit_price_minor)::bigint AS sold_minor,
              sum(round(o.quantity * f.final_unit_price_minor * m.commission_bps / 10000.0))::bigint AS commission_minor
       FROM pickups p JOIN orders o ON o.id = p.order_id JOIN offers f ON f.id = o.offer_id JOIN merchants m ON m.id = o.merchant_id
       WHERE date_trunc('month', p.picked_up_at AT TIME ZONE 'Africa/Lubumbashi') = date_trunc('month', now() AT TIME ZONE 'Africa/Lubumbashi')
       GROUP BY f.currency ORDER BY f.currency`,
    );
    const [settled] = await rows(
      this.db,
      `SELECT count(*) FILTER (WHERE status IN ('closed', 'fulfilled'))::int AS reached,
              count(*) FILTER (WHERE status = 'cancelled' AND ends_at < now())::int AS missed
       FROM offers WHERE ends_at < now() AND status <> 'draft'`,
    );
    const done = settled.reached + settled.missed;
    return toApi({
      ...counts,
      thresholdRate: done === 0 ? null : Math.round((settled.reached * 100) / done),
      offersEnded: done,
      monthVolume: volume,
    });
  }

  // ---------- Zones ----------

  async zones() {
    return toApi(
      await rows(
        this.db,
        `SELECT z.id, z.city, z.commune, z.is_active,
                (SELECT count(*) FROM merchants m WHERE m.zone_id = z.id)::int AS merchants,
                (SELECT count(*) FROM offers o JOIN merchants m ON m.id = o.merchant_id
                   WHERE m.zone_id = z.id AND o.status = 'open')::int AS open_offers
         FROM pickup_zones z ORDER BY z.city, z.commune`,
      ),
    );
  }

  async createZone(staff: StaffMember, city: string, commune: string) {
    return this.db
      .transaction({ type: 'staff', id: staff.id }, async (q) => {
        const [z] = await rows<{ id: string }>(q, `INSERT INTO pickup_zones (city, commune) VALUES ($1, $2) RETURNING id`, [
          city.trim(),
          commune.trim(),
        ]);
        return { id: z.id };
      })
      .catch((e: { code?: string }) => {
        if (e.code === '23505') throw new ConflictException('Cette zone existe déjà.');
        throw e;
      });
  }

  async setZoneActive(staff: StaffMember, id: string, active: boolean) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE pickup_zones SET is_active = $2 WHERE id = $1`, [id, active]);
      if (r.rowCount !== 1) throw new NotFoundException('Zone introuvable.');
      return { ok: true };
    });
  }

  // ---------- Boutiques ----------

  async merchants(q: string, status: string, page: number) {
    return toApi(
      await rows(
        this.db,
        `SELECT m.id, m.name, m.address, m.status, m.commission_bps, m.created_at, z.city, z.commune,
                (SELECT count(*) FROM offers o WHERE o.merchant_id = m.id AND o.status = 'open')::int AS open_offers,
                (SELECT count(*) FROM merchant_members mm WHERE mm.merchant_id = m.id AND mm.removed_at IS NULL)::int AS members,
                (SELECT max(p.picked_up_at) FROM pickups p WHERE p.merchant_id = m.id) AS last_pickup_at
         FROM merchants m JOIN pickup_zones z ON z.id = m.zone_id
         WHERE ($1 = '' OR m.name ILIKE '%' || $1 || '%' OR m.address ILIKE '%' || $1 || '%')
           AND ($2 = '' OR m.status::text = $2)
         ORDER BY m.created_at DESC LIMIT ${PAGE} OFFSET $3`,
        [q, status, (page - 1) * PAGE],
      ),
    );
  }

  async createMerchant(
    staff: StaffMember,
    input: { name: string; zoneId: string; address: string; phone: string; commissionBps: number },
  ) {
    return this.db
      .transaction({ type: 'staff', id: staff.id }, async (q) => {
        const [m] = await rows<{ id: string }>(
          q,
          `INSERT INTO merchants (name, zone_id, address, phone, commission_bps)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [input.name.trim(), input.zoneId, input.address.trim(), input.phone, input.commissionBps],
        );
        return { id: m.id };
      })
      .catch((e: { code?: string }) => {
        if (e.code === '23503') throw new BadRequestException('Zone inconnue.');
        throw e;
      });
  }

  async merchant(staff: StaffMember, id: string) {
    const [m] = await rows(
      this.db,
      `SELECT m.id, m.name, m.address, m.phone, m.status, m.commission_bps, m.created_at, z.id AS zone_id, z.city, z.commune
       FROM merchants m JOIN pickup_zones z ON z.id = m.zone_id WHERE m.id = $1`,
      [id],
    );
    if (!m) throw new NotFoundException('Boutique introuvable.');
    const members = await rows(
      this.db,
      `SELECT mm.id, mm.role, mm.created_at, mm.removed_at, u.full_name, u.phone
       FROM merchant_members mm JOIN users u ON u.id = mm.user_id
       WHERE mm.merchant_id = $1 ORDER BY mm.removed_at NULLS FIRST, mm.created_at`,
      [id],
    );
    const offers = await rows(
      this.db,
      `SELECT o.id, o.title, o.unit_label, o.status, o.currency, o.ends_at, p.confirmed_units, p.threshold_units
       FROM offers o JOIN offer_progress p ON p.offer_id = o.id
       WHERE o.merchant_id = $1 ORDER BY o.created_at DESC LIMIT 30`,
      [id],
    );
    const invoices = await rows(
      this.db,
      `SELECT id, period::text AS period, currency, orders_count, base_minor, commission_bps, commission_minor, status
       FROM merchant_invoices WHERE merchant_id = $1 ORDER BY period DESC, currency`,
      [id],
    );
    return toApi({
      ...m,
      members: members.map((x) => ({ ...x, phone: this.phone(staff, x.phone) })),
      offers,
      invoices,
    });
  }

  async setMerchantStatus(staff: StaffMember, id: string, status: 'pending' | 'active' | 'suspended', reason: string) {
    if (status === 'suspended' && reason.trim().length < 3) throw new BadRequestException('Indiquez le motif.');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE merchants SET status = $2 WHERE id = $1 AND status <> $2`, [id, status]);
      if (r.rowCount !== 1) throw new ConflictException('Boutique introuvable ou déjà dans cet état.');
      await this.journal(staff, `staff.merchant_${status}`, { merchant_id: id, reason: reason.trim() }, q as never);
      return { ok: true };
    });
  }

  async setCommission(staff: StaffMember, id: string, bps: number) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(`UPDATE merchants SET commission_bps = $2 WHERE id = $1`, [id, bps]);
      if (r.rowCount !== 1) throw new NotFoundException('Boutique introuvable.');
      await this.journal(staff, 'staff.merchant_commission', { merchant_id: id, commission_bps: bps }, q as never);
      return { ok: true };
    });
  }

  async addMember(staff: StaffMember, merchantId: string, phone: string, role: 'owner' | 'staff') {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const [u] = await rows<{ id: string }>(q, `SELECT id FROM users WHERE phone = $1`, [phone]);
      if (!u) throw new NotFoundException("Aucun membre n'a ce numéro : la personne doit d'abord s'inscrire dans l'app.");
      await q.query(
        `INSERT INTO merchant_members (merchant_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (merchant_id, user_id) DO UPDATE SET removed_at = NULL, role = EXCLUDED.role`,
        [merchantId, u.id, role],
      );
      return { ok: true };
    });
  }

  async removeMember(staff: StaffMember, merchantId: string, memberId: string) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const [left] = await rows<{ n: number }>(
        q,
        `SELECT count(*)::int AS n FROM merchant_members WHERE merchant_id = $1 AND removed_at IS NULL AND id <> $2`,
        [merchantId, memberId],
      );
      if (left.n < 1) throw new ConflictException('Une boutique garde au moins une personne autorisée.');
      const r = await q.query(
        `UPDATE merchant_members SET removed_at = now() WHERE id = $1 AND merchant_id = $2 AND removed_at IS NULL`,
        [memberId, merchantId],
      );
      if (r.rowCount !== 1) throw new NotFoundException('Employé introuvable.');
      return { ok: true };
    });
  }

  // ---------- Offres ----------

  async offers(q: string, status: string, page: number) {
    return toApi(
      await rows(
        this.db,
        `SELECT o.id, o.title, o.unit_label, o.status, o.currency, o.ends_at, o.regular_price_minor,
                m.name AS merchant_name, z.commune, p.confirmed_units, p.threshold_units, p.reached_unit_price_minor
         FROM offers o JOIN merchants m ON m.id = o.merchant_id JOIN pickup_zones z ON z.id = m.zone_id
         JOIN offer_progress p ON p.offer_id = o.id
         WHERE ($1 = '' OR o.title ILIKE '%' || $1 || '%' OR m.name ILIKE '%' || $1 || '%')
           AND ($2 = '' OR o.status::text = $2)
         ORDER BY o.created_at DESC LIMIT ${PAGE} OFFSET $3`,
        [q, status, (page - 1) * PAGE],
      ),
    );
  }

  async offer(staff: StaffMember, id: string) {
    const [o] = await rows(
      this.db,
      `SELECT o.id, o.title, o.description, o.unit_label, o.status, o.currency, o.ends_at, o.regular_price_minor,
              o.final_unit_price_minor, o.closed_at, o.pickup_window_hours, o.created_at,
              m.id AS merchant_id, m.name AS merchant_name, m.commission_bps, z.commune,
              p.confirmed_units, p.threshold_units, p.reached_unit_price_minor
       FROM offers o JOIN merchants m ON m.id = o.merchant_id JOIN pickup_zones z ON z.id = m.zone_id
       JOIN offer_progress p ON p.offer_id = o.id WHERE o.id = $1`,
      [id],
    );
    if (!o) throw new NotFoundException('Offre introuvable.');
    const tiers = await rows(
      this.db,
      `SELECT min_quantity, unit_price_minor FROM offer_tiers WHERE offer_id = $1 ORDER BY min_quantity`,
      [id],
    );
    const orders = await rows(
      this.db,
      `SELECT ord.id, ord.quantity, ord.status, ord.pickup_code, ord.pickup_name, ord.created_at, u.full_name, u.phone
       FROM orders ord JOIN users u ON u.id = ord.buyer_user_id
       WHERE ord.offer_id = $1 ORDER BY ord.created_at DESC LIMIT 200`,
      [id],
    );
    return toApi({
      ...o,
      tiers,
      orders: orders.map((x) => ({ ...x, phone: this.phone(staff, x.phone) })),
    });
  }

  async cancelOffer(staff: StaffMember, id: string, reason: string) {
    if (reason.trim().length < 3) throw new BadRequestException("Indiquez le motif de l'annulation.");
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const [o] = await rows<{ status: string }>(q, `SELECT status FROM offers WHERE id = $1 FOR UPDATE`, [id]);
      if (!o) throw new NotFoundException('Offre introuvable.');
      if (o.status !== 'draft' && o.status !== 'open') {
        throw new ConflictException("Seule une offre en brouillon ou ouverte peut être annulée.");
      }
      await q.query(`UPDATE offers SET status = 'cancelled' WHERE id = $1`, [id]);
      const cancelled = await q.query(`UPDATE orders SET status = 'cancelled' WHERE offer_id = $1 AND status = 'reserved'`, [id]);
      await this.journal(staff, 'staff.offer_cancelled', { offer_id: id, reason: reason.trim(), orders: cancelled.rowCount }, q as never);
      return { ok: true, ordersCancelled: cancelled.rowCount ?? 0 };
    });
  }

  // ---------- Commandes et retraits ----------

  async orders(staff: StaffMember, q: string, status: string, offerId: string, page: number) {
    const list = await rows(
      this.db,
      `SELECT ord.id, ord.quantity, ord.status, ord.pickup_code, ord.pickup_name, ord.created_at,
              o.id AS offer_id, o.title, o.unit_label, o.currency, o.final_unit_price_minor,
              m.name AS merchant_name, u.full_name, u.phone,
              pay.method AS pay_method, pay.status AS pay_status, p.picked_up_at
       FROM orders ord JOIN offers o ON o.id = ord.offer_id JOIN merchants m ON m.id = ord.merchant_id
       JOIN users u ON u.id = ord.buyer_user_id
       LEFT JOIN LATERAL (SELECT method, status FROM order_payments WHERE order_id = ord.id AND status <> 'rejected'
                          ORDER BY created_at DESC LIMIT 1) pay ON true
       LEFT JOIN pickups p ON p.order_id = ord.id
       WHERE ($1 = '' OR ord.pickup_code ILIKE '%' || $1 || '%' OR ord.pickup_name ILIKE '%' || $1 || '%'
               OR u.full_name ILIKE '%' || $1 || '%' OR o.title ILIKE '%' || $1 || '%')
         AND ($2 = '' OR ord.status::text = $2)
         AND ($3 = '' OR o.id::text = $3)
       ORDER BY ord.created_at DESC LIMIT ${PAGE} OFFSET $4`,
      [q, status, offerId, (page - 1) * PAGE],
    );
    return toApi(list.map((x) => ({ ...x, phone: this.phone(staff, x.phone) })));
  }

  // ---------- Factures ----------

  /** Premier jour du mois « AAAA-MM », ou 400. */
  private monthStart(month: string): string {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Mois invalide (AAAA-MM).');
    return `${month}-01`;
  }

  async invoices(month: string) {
    const start = month ? this.monthStart(month) : null;
    return toApi(
      await rows(
        this.db,
        `SELECT i.id, i.period::text AS period, i.currency, i.orders_count, i.base_minor, i.commission_bps,
                i.commission_minor, i.status, i.issued_at, i.settled_at, i.note, m.id AS merchant_id, m.name AS merchant_name
         FROM merchant_invoices i JOIN merchants m ON m.id = i.merchant_id
         WHERE ($1::date IS NULL OR i.period = $1::date)
         ORDER BY i.period DESC, m.name, i.currency LIMIT 300`,
        [start],
      ),
    );
  }

  /** Émet les factures d'un mois terminé, d'après les retraits confirmés. Refaire l'appel ne duplique rien. */
  async generateInvoices(staff: StaffMember, month: string) {
    const start = this.monthStart(month);
    const [{ ended }] = await rows<{ ended: boolean }>(
      this.db,
      `SELECT $1::date < date_trunc('month', now() AT TIME ZONE 'Africa/Lubumbashi')::date AS ended`,
      [start],
    );
    if (!ended) throw new BadRequestException("Ce mois n'est pas terminé : facturez-le le mois suivant.");
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const inserted = await q.query(
        `INSERT INTO merchant_invoices (merchant_id, period, currency, orders_count, base_minor, commission_bps, commission_minor, issued_by_staff)
         SELECT m.id, $1::date, f.currency, count(*), sum(ord.quantity * f.final_unit_price_minor),
                m.commission_bps, round(sum(ord.quantity * f.final_unit_price_minor) * m.commission_bps / 10000.0), $2
         FROM pickups p JOIN orders ord ON ord.id = p.order_id JOIN offers f ON f.id = ord.offer_id JOIN merchants m ON m.id = ord.merchant_id
         WHERE ${DRC_DAY('p.picked_up_at')} >= $1::date AND ${DRC_DAY('p.picked_up_at')} < ($1::date + interval '1 month')::date
         GROUP BY m.id, f.currency, m.commission_bps
         ON CONFLICT (merchant_id, period, currency) DO NOTHING`,
        [start, staff.id],
      );
      await this.journal(staff, 'staff.invoices_generated', { period: start, created: inserted.rowCount }, q as never);
      return { created: inserted.rowCount ?? 0 };
    });
  }

  async settleInvoice(staff: StaffMember, id: string, status: 'paid' | 'void', note: string) {
    if (status === 'void' && note.trim().length < 3) throw new BadRequestException("Indiquez le motif de l'annulation.");
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const r = await q.query(
        `UPDATE merchant_invoices SET status = $2, settled_by_staff = $3, settled_at = now(), note = nullif($4, '')
         WHERE id = $1 AND status = 'issued'`,
        [id, status, staff.id, note.trim()],
      );
      if (r.rowCount !== 1) throw new ConflictException('Facture introuvable ou déjà réglée.');
      await this.journal(staff, `staff.invoice_${status}`, { invoice_id: id, note: note.trim() }, q as never);
      return { ok: true };
    });
  }

  // ---------- Rapport de pilote ----------

  /** Les indicateurs à mesurer pendant le pilote (docs/modele-economique.md §6). */
  async report(days: number) {
    const [offers] = await rows(
      this.db,
      `SELECT count(*) FILTER (WHERE status IN ('closed', 'fulfilled'))::int AS reached,
              count(*) FILTER (WHERE status = 'cancelled' AND ends_at < now())::int AS missed,
              count(*) FILTER (WHERE status = 'open')::int AS running
       FROM offers WHERE created_at > now() - make_interval(days => $1)`,
      [days],
    );
    const [units] = await rows(
      this.db,
      `SELECT coalesce(avg(u), 0)::float AS avg_units FROM
         (SELECT sum(quantity) AS u FROM orders o JOIN offers f ON f.id = o.offer_id
          WHERE f.created_at > now() - make_interval(days => $1) AND o.status <> 'cancelled' GROUP BY f.id) t`,
      [days],
    );
    const [pickups] = await rows(
      this.db,
      `SELECT count(*) FILTER (WHERE status = 'picked_up')::int AS picked_up,
              count(*) FILTER (WHERE status = 'expired')::int AS expired
       FROM orders WHERE created_at > now() - make_interval(days => $1)`,
      [days],
    );
    const [people] = await rows(
      this.db,
      `SELECT count(DISTINCT buyer_user_id)::int AS buyers FROM orders WHERE created_at > now() - make_interval(days => $1)`,
      [days],
    );
    const [sms] = await rows(
      this.db,
      `SELECT count(*)::int AS sent FROM notifications WHERE channel = 'sms' AND status = 'sent'
         AND created_at > now() - make_interval(days => $1)`,
      [days],
    );
    const perMerchant = await rows(
      this.db,
      `SELECT m.id, m.name, count(p.order_id)::int AS pickups,
              coalesce(sum(ord.quantity * f.final_unit_price_minor), 0)::bigint AS sold_minor, f.currency
       FROM merchants m
       LEFT JOIN orders ord ON ord.merchant_id = m.id
       LEFT JOIN offers f ON f.id = ord.offer_id
       LEFT JOIN pickups p ON p.order_id = ord.id AND p.picked_up_at > now() - make_interval(days => $1)
       WHERE m.status = 'active' GROUP BY m.id, m.name, f.currency ORDER BY sold_minor DESC LIMIT 10`,
      [days],
    );
    const ended = offers.reached + offers.missed;
    const closedOrders = pickups.picked_up + pickups.expired;
    return toApi({
      days,
      offers: { ...offers, thresholdRate: ended === 0 ? null : Math.round((offers.reached * 100) / ended) },
      averageUnitsPerOffer: Math.round(units.avg_units * 10) / 10,
      pickups: { ...pickups, pickupRate: closedOrders === 0 ? null : Math.round((pickups.picked_up * 100) / closedOrders) },
      buyers: people.buyers,
      smsSent: sms.sent,
      smsPerBuyer: people.buyers === 0 ? null : Math.round((sms.sent / people.buyers) * 10) / 10,
      merchants: perMerchant.map((m) => ({ ...m, soldMinor: m.sold_minor })),
    });
  }

  // ---------- Alertes ----------

  /** Signaux du commerce à vérifier : des repères pour l'équipe, pas des preuves. */
  async alerts() {
    const endingBelow = await rows(
      this.db,
      `SELECT o.id, o.title, m.name AS merchant_name, o.ends_at, p.confirmed_units, p.threshold_units
       FROM offers o JOIN merchants m ON m.id = o.merchant_id JOIN offer_progress p ON p.offer_id = o.id
       WHERE o.status = 'open' AND o.ends_at BETWEEN now() AND now() + interval '48 hours'
         AND p.confirmed_units < p.threshold_units ORDER BY o.ends_at`,
    );
    const inactive = await rows(
      this.db,
      `SELECT m.id, m.name FROM merchants m WHERE m.status = 'active' AND m.created_at < now() - interval '30 days'
         AND NOT EXISTS (SELECT 1 FROM offers o WHERE o.merchant_id = m.id AND o.created_at > now() - interval '30 days')
       ORDER BY m.name`,
    );
    const noShowBuyers = await rows(
      this.db,
      `SELECT u.id, u.full_name, count(*)::int AS no_shows FROM orders o JOIN users u ON u.id = o.buyer_user_id
       WHERE o.status = 'expired' AND o.created_at > now() - interval '90 days'
       GROUP BY u.id, u.full_name HAVING count(*) >= 2 ORDER BY no_shows DESC LIMIT 20`,
    );
    const noShowMerchants = await rows(
      this.db,
      `SELECT m.id, m.name, count(*)::int AS no_shows FROM orders o JOIN merchants m ON m.id = o.merchant_id
       WHERE o.status = 'expired' AND o.created_at > now() - interval '90 days'
       GROUP BY m.id, m.name HAVING count(*) >= 3 ORDER BY no_shows DESC LIMIT 20`,
    );
    const unpaid = await rows(
      this.db,
      `SELECT i.id, m.name AS merchant_name, i.period::text AS period, i.currency, i.commission_minor,
              (now() - i.issued_at) > interval '30 days' AS late
       FROM merchant_invoices i JOIN merchants m ON m.id = i.merchant_id WHERE i.status = 'issued' ORDER BY i.period`,
    );
    return toApi({ endingBelow, inactive, noShowBuyers, noShowMerchants, unpaid });
  }

  // ---------- Recherche globale ----------

  /** Un nom, un numéro, un code de retrait : boutiques, offres, commandes (et membres, tontines hors rôle Commerce). */
  async search(staff: StaffMember, q: string) {
    const term = q.trim();
    if (term.length < 2) return { merchants: [], offers: [], orders: [], users: [], groups: [] };
    const merchants = await rows(
      this.db,
      `SELECT id, name, status FROM merchants WHERE name ILIKE '%' || $1 || '%' OR address ILIKE '%' || $1 || '%' OR phone LIKE '%' || $1 || '%' LIMIT 8`,
      [term],
    );
    const offers = await rows(
      this.db,
      `SELECT o.id, o.title, o.status, m.name AS merchant_name FROM offers o JOIN merchants m ON m.id = o.merchant_id
       WHERE o.title ILIKE '%' || $1 || '%' LIMIT 8`,
      [term],
    );
    const orders = await rows(
      this.db,
      `SELECT ord.id, ord.pickup_code, ord.pickup_name, ord.status, o.id AS offer_id, o.title FROM orders ord JOIN offers o ON o.id = ord.offer_id
       WHERE ord.pickup_code ILIKE '%' || $1 || '%' OR ord.pickup_name ILIKE '%' || $1 || '%' LIMIT 8`,
      [term],
    );
    let users: Record<string, unknown>[] = [];
    let groups: Record<string, unknown>[] = [];
    if (staff.role !== 'commerce') {
      users = (
        await rows<{ id: string; full_name: string; phone: string }>(
          this.db,
          `SELECT id, full_name, phone FROM users WHERE full_name ILIKE '%' || $1 || '%' OR phone LIKE '%' || $1 || '%' LIMIT 8`,
          [term],
        )
      ).map((u) => ({ ...u, phone: this.phone(staff, u.phone) }));
      groups = await rows(this.db, `SELECT id, name, status FROM groups WHERE name ILIKE '%' || $1 || '%' LIMIT 8`, [term]);
    }
    return toApi({ merchants, offers, orders, users, groups });
  }

  // ---------- Exports ----------

  async exportCsv(staff: StaffMember, kind: CommerceExport, month: string): Promise<{ filename: string; csv: string }> {
    const stamp = new Date().toISOString().slice(0, 10);
    let header: string[];
    let data: (string | number | null)[][];
    if (kind === 'orders') {
      const list = await rows(
          this.db,
          `SELECT ord.created_at, m.name AS merchant, o.title, o.unit_label, ord.quantity, ord.status, ord.pickup_code, ord.pickup_name,
                  u.full_name, u.phone, o.currency, o.final_unit_price_minor, pay.method, p.picked_up_at
           FROM orders ord JOIN offers o ON o.id = ord.offer_id JOIN merchants m ON m.id = ord.merchant_id JOIN users u ON u.id = ord.buyer_user_id
           LEFT JOIN LATERAL (SELECT method FROM order_payments WHERE order_id = ord.id AND status = 'confirmed' LIMIT 1) pay ON true
           LEFT JOIN pickups p ON p.order_id = ord.id
           ORDER BY ord.created_at DESC LIMIT 5000`,
      );
      header = ['Date', 'Boutique', 'Produit', 'Unité', 'Quantité', 'Statut', 'Code de retrait', 'Nom du retrait', 'Acheteur', 'Téléphone', 'Devise', 'Prix final unitaire', 'Moyen de paiement', 'Retiré le'];
      data = list.map((r) => [r.created_at?.toISOString?.() ?? r.created_at, r.merchant, r.title, r.unit_label, r.quantity, r.status,
        r.pickup_code, r.pickup_name, r.full_name, this.phone(staff, r.phone), r.currency,
        r.final_unit_price_minor === null ? null : amount(Number(r.final_unit_price_minor), r.currency), r.method, r.picked_up_at?.toISOString?.() ?? null]);
    } else if (kind === 'pickups') {
      const list = await rows(
        this.db,
        `SELECT p.picked_up_at, m.name AS merchant, o.title, ord.quantity, ord.pickup_code, o.currency, o.final_unit_price_minor, m.commission_bps
         FROM pickups p JOIN orders ord ON ord.id = p.order_id JOIN offers o ON o.id = ord.offer_id JOIN merchants m ON m.id = ord.merchant_id
         ORDER BY p.picked_up_at DESC LIMIT 5000`,
      );
      header = ['Retiré le', 'Boutique', 'Produit', 'Quantité', 'Code', 'Devise', 'Montant vendu', 'Commission (%)', 'Commission due'];
      data = list.map((r) => {
        const sold = Number(r.quantity) * Number(r.final_unit_price_minor);
        return [r.picked_up_at.toISOString(), r.merchant, r.title, r.quantity, r.pickup_code, r.currency, amount(sold, r.currency),
          r.commission_bps / 100, amount(Math.round((sold * r.commission_bps) / 10000), r.currency)];
      });
    } else if (kind === 'invoices') {
      const list = await this.invoices(month);
      header = ['Mois', 'Boutique', 'Devise', 'Retraits', 'Ventes', 'Commission (%)', 'Commission due', 'Statut', 'Réglée le', 'Note'];
      data = list.map((i: any) => [i.period, i.merchantName, i.currency, i.ordersCount, amount(i.baseMinor, i.currency),
        i.commissionBps / 100, amount(i.commissionMinor, i.currency), i.status, i.settledAt ?? null, i.note ?? null]);
    } else {
      const list = await this.offers('', '', 1);
      header = ['Produit', 'Unité', 'Boutique', 'Zone', 'Statut', 'Fin', 'Unités confirmées', 'Seuil', 'Devise', 'Prix habituel'];
      data = list.map((o: any) => [o.title, o.unitLabel, o.merchantName, o.commune, o.status, o.endsAt, o.confirmedUnits, o.thresholdUnits,
        o.currency, amount(o.regularPriceMinor, o.currency)]);
    }
    await this.journal(staff, 'staff.export', { kind: `commerce_${kind}`, rows: data.length });
    return { filename: `mchango-${kind}-${stamp}.csv`, csv: toCsv(header, data) };
  }
}
