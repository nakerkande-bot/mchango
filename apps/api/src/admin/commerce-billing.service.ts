import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { rows, toApi } from '../purchases/sql.js';
import type { StaffMember } from './staff-auth.service.js';
import { journalStaff } from './staff-journal.js';
import { DRC_DAY } from './commerce-sql.js';

/** Premier jour du mois « AAAA-MM », ou 400. */
function monthStart(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Mois invalide (AAAA-MM).');
  return `${month}-01`;
}

/**
 * Factures mensuelles : la commission due par la boutique, calculée sur les retraits confirmés.
 * Mchango ne touche jamais l'argent des achats.
 */
@Injectable()
export class CommerceBillingService {
  constructor(private readonly db: Db) {}

  async invoices(month: string) {
    const start = month ? monthStart(month) : null;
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
    const start = monthStart(month);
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
      await journalStaff(q, staff, 'staff.invoices_generated', { period: start, created: inserted.rowCount });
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
      await journalStaff(q, staff, `staff.invoice_${status}`, { invoice_id: id, note: note.trim() });
      return { ok: true };
    });
  }
}
