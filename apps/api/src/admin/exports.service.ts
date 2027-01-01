import { Injectable } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import { TODAY_DRC_SQL } from '../groups/membership.js';
import { csvAmount, toCsv } from './csv.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';
import { DisputesService } from './disputes.service.js';

export type ExportKind = 'disputes' | 'late' | 'audit';

/** Exports CSV ; chacun est inscrit au journal. */
@Injectable()
export class ExportsService {
  constructor(
    private readonly db: Db,
    private readonly disputes: DisputesService,
  ) {}

  /** Export CSV, journalisé (qui a sorti quelles données, quand). */
  async exportCsv(staff: StaffMember, kind: ExportKind, chainId = 'staff'): Promise<{ filename: string; csv: string }> {
    let header: string[];
    let rows: (string | number | null)[][];
    if (kind === 'disputes') {
      const list = await this.disputes.list(staff, '');
      header = ['Ouvert le', 'Statut', 'Tontine', 'Tour', 'Payeur', 'Téléphone payeur', 'Bénéficiaire', 'Téléphone bénéficiaire',
        'Montant', 'Devise', 'Moyen', 'ID de transaction', 'Motif', 'Décision', 'Résolu le', 'Nature'];
      rows = list.map((d) => [d.openedAt, d.status, d.group.name, d.group.cycleNumber, d.payer.fullName, d.payer.phone,
        d.receiver.fullName, d.receiver.phone, csvAmount(d.payment.amountMinor, d.payment.currency), d.payment.currency,
        d.payment.method, d.payment.txReference, d.reason, d.resolutionNote, d.resolvedAt,
        d.kind === 'remittance' ? 'Remise du président' : 'Cotisation']);
    } else if (kind === 'late') {
      const { rows: late } = await this.db.query<{
        group_name: string; cycle_number: number; due_date: string; payer: string; payer_phone: string;
        beneficiary: string; amount: string; currency: string;
      }>(
        `SELECT g.name AS group_name, c.cycle_number, c.due_date::text AS due_date, u.full_name AS payer, u.phone AS payer_phone,
                bu.full_name AS beneficiary, g.contribution_amount_minor AS amount, g.currency
         FROM cycles c
         JOIN groups g ON g.id = c.group_id AND g.status = 'active'
         JOIN memberships m ON m.group_id = c.group_id AND m.status = 'active' AND owes_contribution(m, c)
         JOIN users u ON u.id = m.user_id
         JOIN memberships bm ON bm.id = c.beneficiary_membership_id JOIN users bu ON bu.id = bm.user_id
         WHERE c.due_date < ${TODAY_DRC_SQL} AND c.due_date >= ${TODAY_DRC_SQL} - 30
           AND NOT EXISTS (SELECT 1 FROM contributions k
                           WHERE k.cycle_id = c.id AND k.payer_membership_id = m.id AND k.status <> 'rejected')
         ORDER BY c.due_date, g.name, u.full_name`,
      );
      header = ['Échéance', 'Tontine', 'Tour', 'Payeur', 'Téléphone', 'Bénéficiaire', 'Montant attendu', 'Devise'];
      rows = late.map((l) => [l.due_date, l.group_name, l.cycle_number, l.payer, visiblePhone(staff, l.payer_phone),
        l.beneficiary, csvAmount(Number(l.amount), l.currency), l.currency]);
    } else {
      const { rows: events } = await this.db.query<{
        seq: string; action: string; actor_type: string; actor_id: string | null; payload: string; prev_hash: string; hash: string; created_at: Date;
      }>(
        `SELECT seq, action, actor_type, actor_id, payload, prev_hash, hash, created_at FROM audit_log
         WHERE chain_id = $1 ORDER BY seq LIMIT 50000`,
        [chainId],
      );
      header = ['Séquence', 'Date', 'Action', 'Acteur', 'Identifiant acteur', 'Contenu', 'Empreinte précédente', 'Empreinte'];
      rows = events.map((e) => [Number(e.seq), iso(e.created_at), e.action, e.actor_type, e.actor_id, e.payload, e.prev_hash, e.hash]);
    }
    await this.db.transaction({ type: 'staff', id: staff.id }, (q) =>
      appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: 'staff.data_exported',
        payload: { kind, chain_id: kind === 'audit' ? chainId : null, rows: rows.length },
      }),
    );
    const day = new Date().toISOString().slice(0, 10);
    const suffix = kind === 'audit' ? `-${chainId.replace(':', '-')}` : '';
    return { filename: `mchango-${kind}${suffix}-${day}.csv`, csv: toCsv(header, rows) };
  }
}
