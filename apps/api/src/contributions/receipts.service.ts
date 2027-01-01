import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { activeMembership } from '../groups/membership.js';
import type { PayMethod } from './contribution.js';
import { receiptProof } from './receipt-proof.js';

/** Numéros masqués quand le président collecte : chacun ne voit que le sien (spec/president-collecteur.md). */
const phoneFor = (collects: boolean, userId: string, ownerId: string, phone: string) =>
  collects && userId !== ownerId ? null : phone;

/** Reçus vérifiables des cotisations confirmées. */
@Injectable()
export class ReceiptsService {
  constructor(private readonly db: Db) {}

  /**
   * Reçu d'une cotisation confirmée. Il renvoie à l'événement du journal qui l'a confirmée
   * (seq + hash) : le QR code permet de retrouver et de vérifier cet événement.
   */
  async receipt(userId: string, contributionId: string) {
    const found = await this.db.query<{
      id: string;
      group_id: string;
      status: string;
      receipt_number: string | null;
      group_name: string;
      currency: string;
      amount_minor: string;
      method: PayMethod;
      tx_reference: string | null;
      is_late: boolean;
      declared_at: Date;
      cycle_number: number;
      due_date: string;
      collects: boolean;
      payer_user: string;
      beneficiary_user: string;
      received_by: string;
      payer_name: string;
      payer_phone: string;
      beneficiary_name: string;
      beneficiary_phone: string;
      witness_name: string | null;
      confirmed_at: Date | null;
    }>(
      `SELECT k.id, k.group_id, k.status, k.receipt_number, g.name AS group_name, g.currency,
              k.amount_minor, k.method, k.tx_reference, k.is_late, k.declared_at,
              c.cycle_number, c.due_date::text AS due_date,
              g.payout_mode = 'president' AS collects, pu.id AS payer_user, bu.id AS beneficiary_user,
              ru.full_name AS received_by, pu.full_name AS payer_name, pu.phone AS payer_phone,
              bu.full_name AS beneficiary_name, bu.phone AS beneficiary_phone,
              wu.full_name AS witness_name,
              (SELECT max(f.confirmed_at) FROM confirmations f
               WHERE f.contribution_id = k.id AND f.decision IN ('confirm', 'witness', 'validate')) AS confirmed_at
       FROM contributions k
       JOIN groups g ON g.id = k.group_id
       JOIN cycles c ON c.id = k.cycle_id
       JOIN memberships pm ON pm.id = k.payer_membership_id JOIN users pu ON pu.id = pm.user_id
       JOIN memberships rm ON rm.id = k.receiver_membership_id JOIN users ru ON ru.id = rm.user_id
       JOIN memberships bm ON bm.id = c.beneficiary_membership_id JOIN users bu ON bu.id = bm.user_id
       LEFT JOIN memberships wm ON wm.id = k.witness_membership_id
       LEFT JOIN users wu ON wu.id = wm.user_id
       WHERE k.id = $1`,
      [contributionId],
    );
    const r = found.rows[0];
    if (!r || !(await activeMembership(this.db, userId, r.group_id))) {
      throw new NotFoundException('Cotisation introuvable.');
    }
    if (r.status !== 'confirmed' || !r.receipt_number) {
      throw new ConflictException("Pas encore de reçu : la cotisation n'est pas confirmée.");
    }

    const { receiptNumber, audit, qrPayload } = await receiptProof(this.db, {
      table: 'contributions',
      id: r.id,
      groupId: r.group_id,
      number: r.receipt_number,
    });
    return {
      receiptNumber,
      contributionId: r.id,
      groupId: r.group_id,
      groupName: r.group_name,
      cycleNumber: r.cycle_number,
      dueDate: r.due_date,
      currency: r.currency,
      amountMinor: Number(r.amount_minor),
      method: r.method,
      txReference: r.tx_reference,
      isLate: r.is_late,
      payer: { fullName: r.payer_name, phone: phoneFor(r.collects, userId, r.payer_user, r.payer_phone) },
      beneficiary: {
        fullName: r.beneficiary_name,
        phone: phoneFor(r.collects, userId, r.beneficiary_user, r.beneficiary_phone),
      },
      // Celui qui a reçu l'argent : le président s'il collecte, sinon le bénéficiaire
      receivedBy: { fullName: r.received_by },
      witness: r.witness_name ? { fullName: r.witness_name } : null,
      declaredAt: r.declared_at.toISOString(),
      confirmedAt: r.confirmed_at!.toISOString(),
      audit,
      qrPayload,
    };
  }
}
