import { ForbiddenException, Injectable } from '@nestjs/common';
import { photoUrlSql } from '../common/photo-url.js';
import { requireMember } from '../groups/membership.js';
import { Db } from '../infra/database.js';
import type { PayMethod } from './contribution.js';

interface PendingRow {
  id: string;
  group_id: string;
  group_name: string;
  currency: string;
  my_id: string;
  my_role: string;
  cycle_number: number;
  started: boolean;
  payer_id: string;
  payer_name: string;
  payer_photo: string | null;
  receiver_id: string;
  receiver_name: string;
  witness_id: string | null;
  witness_name: string | null;
  amount: string;
  method: PayMethod;
  tx_reference: string | null;
  status: string;
  received: boolean;
  witnessed: boolean;
  validated: boolean;
}

/** Ce que cette personne peut faire maintenant (null : c'est à quelqu'un d'autre de répondre). */
function actionOf(r: PendingRow) {
  if (r.started && !r.received && r.receiver_id === r.my_id) return 'confirm' as const;
  if (!r.witnessed && r.witness_id === r.my_id) return 'witness' as const;
  if (r.received && !r.validated && r.my_role === 'president') return 'validate' as const;
  return null;
}

const toPending = (r: PendingRow) => ({
  contributionId: r.id,
  cycleNumber: r.cycle_number,
  // « J'ai reçu » attend que le tour ait commencé (sauf pour le président qui collecte)
  started: r.started,
  payer: { membershipId: r.payer_id, fullName: r.payer_name, photo: r.payer_photo },
  receiver: { membershipId: r.receiver_id, fullName: r.receiver_name },
  amountMinor: Number(r.amount),
  method: r.method,
  txReference: r.tx_reference,
  status: r.status,
  myAction: actionOf(r),
});

/** Paiements déclarés, pas encore confirmés : la rubrique du président et le menu « À vérifier » (spec/cycles.md). */
@Injectable()
export class ApprovalsService {
  constructor(private readonly db: Db) {}

  /** Paiements déclarés mais pas encore confirmés, tous tours confondus, et qui doit encore répondre. */
  async pending(userId: string, groupId: string) {
    const me = await requireMember(this.db, userId, groupId);
    if (me.role !== 'president') throw new ForbiddenException('Seul le président voit cette rubrique.');
    return (await this.rows(userId, groupId)).map((r) => ({
      ...toPending(r),
      // Les autres dont on attend la réponse
      waitingFor: [
        ...(!r.received && r.receiver_id !== me.id ? [r.receiver_name] : []),
        ...(!r.witnessed && r.witness_id !== me.id ? [r.witness_name] : []),
      ],
    }));
  }

  /**
   * Menu « À vérifier » : ce qui attend la réponse de cette personne, toutes tontines confondues.
   * La part du président (`kind: 'presidentFee'`) y est aussi : c'est lui qui dit l'avoir reçue ;
   * et la somme remise par le président qui collecte (`kind: 'remittance'`), pour le bénéficiaire.
   */
  async mine(userId: string) {
    const payments = (await this.rows(userId, null))
      .filter((r) => actionOf(r) !== null)
      .map((r) => ({
        kind: 'contribution' as const,
        groupId: r.group_id,
        groupName: r.group_name,
        currency: r.currency,
        ...toPending(r),
      }));
    const fees = await this.db.query<PendingRow & { kind: 'presidentFee' | 'remittance' }>(
      `SELECT f.kind, f.id, f.group_id, g.name AS group_name, g.currency, c.cycle_number, f.payer_membership_id AS payer_id,
              pu.full_name AS payer_name, ${photoUrlSql('pu.id')} AS payer_photo, me.id AS receiver_id, mu.full_name AS receiver_name,
              f.amount_minor AS amount, f.method, f.tx_reference, f.status
       FROM (SELECT 'presidentFee' AS kind, id, group_id, cycle_id, payer_membership_id, receiver_membership_id,
                    amount_minor, method, tx_reference, status::text AS status, declared_at FROM president_fees
             UNION ALL
             SELECT 'remittance', id, group_id, cycle_id, payer_membership_id, receiver_membership_id,
                    amount_minor, method, tx_reference, status::text, declared_at FROM remittances) f
       JOIN memberships me ON me.id = f.receiver_membership_id AND me.user_id = $1 AND me.status = 'active'
       JOIN users mu ON mu.id = me.user_id
       JOIN groups g ON g.id = f.group_id JOIN cycles c ON c.id = f.cycle_id
       JOIN memberships pm ON pm.id = f.payer_membership_id JOIN users pu ON pu.id = pm.user_id
       WHERE f.status IN ('declared', 'disputed')
       ORDER BY f.declared_at`,
      [userId],
    );
    return [
      ...payments,
      ...fees.rows.map((r) => ({
        kind: r.kind,
        groupId: r.group_id,
        groupName: r.group_name,
        currency: r.currency,
        ...toPending({ ...r, started: true }),
        myAction: 'confirm' as const,
      })),
    ];
  }

  /** Paiements en attente des tontines de cette personne, ou d'une seule (`groupId`). */
  private async rows(userId: string, groupId: string | null) {
    const { rows } = await this.db.query<PendingRow>(
      `SELECT k.id, k.group_id, g.name AS group_name, g.currency, me.id AS my_id, me.role::text AS my_role,
              c.cycle_number,
              c.status <> 'upcoming' OR k.receiver_membership_id <> c.beneficiary_membership_id AS started, k.payer_membership_id AS payer_id, pu.full_name AS payer_name, ${photoUrlSql('pu.id')} AS payer_photo,
              k.receiver_membership_id AS receiver_id, ru.full_name AS receiver_name,
              k.witness_membership_id AS witness_id, wu.full_name AS witness_name,
              k.amount_minor AS amount, k.method, k.tx_reference, k.status,
              EXISTS (SELECT 1 FROM confirmations f WHERE f.contribution_id = k.id AND f.decision = 'confirm') AS received,
              (k.method <> 'cash' OR EXISTS (SELECT 1 FROM confirmations f
                WHERE f.contribution_id = k.id AND f.decision = 'witness')) AS witnessed,
              (NOT contribution_needs_president(k) OR EXISTS (SELECT 1 FROM confirmations f
                WHERE f.contribution_id = k.id AND f.decision = 'validate')) AS validated
       FROM contributions k
       JOIN memberships me ON me.group_id = k.group_id AND me.user_id = $1 AND me.status = 'active'
       JOIN groups g ON g.id = k.group_id
       JOIN cycles c ON c.id = k.cycle_id
       JOIN memberships pm ON pm.id = k.payer_membership_id JOIN users pu ON pu.id = pm.user_id
       JOIN memberships rm ON rm.id = k.receiver_membership_id JOIN users ru ON ru.id = rm.user_id
       LEFT JOIN memberships wm ON wm.id = k.witness_membership_id LEFT JOIN users wu ON wu.id = wm.user_id
       WHERE ($2::uuid IS NULL OR k.group_id = $2) AND k.status IN ('declared', 'disputed') AND c.status <> 'cancelled'
       ORDER BY c.cycle_number, k.declared_at`,
      [userId, groupId],
    );
    return rows;
  }
}
