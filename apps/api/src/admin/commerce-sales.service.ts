import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { rows, toApi } from '../purchases/sql.js';
import { visiblePhone } from './phone-visibility.js';
import type { StaffMember } from './staff-auth.service.js';
import { journalStaff } from './staff-journal.js';
import { PAGE } from './commerce-sql.js';

/** Offres, commandes et retraits, vus par l'équipe. */
@Injectable()
export class CommerceSalesService {
  constructor(private readonly db: Db) {}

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
      orders: orders.map((x) => ({ ...x, phone: visiblePhone(staff, x.phone) })),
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
      await journalStaff(q, staff, 'staff.offer_cancelled', { offer_id: id, reason: reason.trim(), orders: cancelled.rowCount });
      return { ok: true, ordersCancelled: cancelled.rowCount ?? 0 };
    });
  }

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
    return toApi(list.map((x) => ({ ...x, phone: visiblePhone(staff, x.phone) })));
  }
}
