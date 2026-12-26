import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { rows } from '../purchases/sql.js';
import { csvAmount, toCsv } from './csv.js';
import { visiblePhone } from './phone-visibility.js';
import type { StaffMember } from './staff-auth.service.js';
import { journalStaff } from './staff-journal.js';
import { CommerceBillingService } from './commerce-billing.service.js';
import { CommerceSalesService } from './commerce-sales.service.js';

export type CommerceExport = 'orders' | 'pickups' | 'invoices' | 'offers';

/** Exports CSV du commerce ; chacun est inscrit au journal. */
@Injectable()
export class CommerceExportsService {
  constructor(
    private readonly db: Db,
    private readonly billing: CommerceBillingService,
    private readonly sales: CommerceSalesService,
  ) {}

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
        r.pickup_code, r.pickup_name, r.full_name, visiblePhone(staff, r.phone), r.currency,
        r.final_unit_price_minor === null ? null : csvAmount(Number(r.final_unit_price_minor), r.currency), r.method, r.picked_up_at?.toISOString?.() ?? null]);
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
        return [r.picked_up_at.toISOString(), r.merchant, r.title, r.quantity, r.pickup_code, r.currency, csvAmount(sold, r.currency),
          r.commission_bps / 100, csvAmount(Math.round((sold * r.commission_bps) / 10000), r.currency)];
      });
    } else if (kind === 'invoices') {
      const list = await this.billing.invoices(month);
      header = ['Mois', 'Boutique', 'Devise', 'Retraits', 'Ventes', 'Commission (%)', 'Commission due', 'Statut', 'Réglée le', 'Note'];
      data = list.map((i: any) => [i.period, i.merchantName, i.currency, i.ordersCount, csvAmount(i.baseMinor, i.currency),
        i.commissionBps / 100, csvAmount(i.commissionMinor, i.currency), i.status, i.settledAt ?? null, i.note ?? null]);
    } else {
      const list = await this.sales.offers('', '', 1);
      header = ['Produit', 'Unité', 'Boutique', 'Zone', 'Statut', 'Fin', 'Unités confirmées', 'Seuil', 'Devise', 'Prix habituel'];
      data = list.map((o: any) => [o.title, o.unitLabel, o.merchantName, o.commune, o.status, o.endsAt, o.confirmedUnits, o.thresholdUnits,
        o.currency, csvAmount(o.regularPriceMinor, o.currency)]);
    }
    await journalStaff(this.db, staff, 'staff.export', { kind: `commerce_${kind}`, rows: data.length });
    return { filename: `mchango-${kind}-${stamp}.csv`, csv: toCsv(header, data) };
  }
}
