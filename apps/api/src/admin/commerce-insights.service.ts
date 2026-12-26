import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { rows, toApi } from '../purchases/sql.js';
import { visiblePhone } from './phone-visibility.js';
import type { StaffMember } from './staff-auth.service.js';
import { DRC_DAY } from './commerce-sql.js';

/** Vue d'ensemble du commerce : chiffres, rapport de pilote, alertes et recherche. */
@Injectable()
export class CommerceInsightsService {
  constructor(private readonly db: Db) {}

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
      ).map((u) => ({ ...u, phone: visiblePhone(staff, u.phone) }));
      groups = await rows(this.db, `SELECT id, name, status FROM groups WHERE name ILIKE '%' || $1 || '%' LIMIT 8`, [term]);
    }
    return toApi({ merchants, offers, orders, users, groups });
  }
}
