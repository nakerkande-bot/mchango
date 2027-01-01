import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { activeMembership } from '../groups/membership.js';
import type { PayMethod } from './contribution.js';
import { receiptProof } from './receipt-proof.js';

/** Reçu de la somme remise par le président au bénéficiaire du tour (spec/president-collecteur.md). */
@Injectable()
export class RemittanceReceiptsService {
  constructor(private readonly db: Db) {}

  /** Même forme que le reçu d'une cotisation (spec/receipts.md), pour tout membre de la tontine. */
  async receipt(userId: string, remittanceId: string) {
    const { rows } = await this.db.query<{
      id: string;
      group_id: string;
      receipt_number: string | null;
      group_name: string;
      currency: string;
      amount_minor: string;
      method: PayMethod;
      tx_reference: string | null;
      declared_at: Date;
      decided_at: Date | null;
      cycle_number: number;
      due_date: string;
      president_user: string;
      president_name: string;
      president_phone: string;
      beneficiary_user: string;
      beneficiary_name: string;
      beneficiary_phone: string;
    }>(
      `SELECT r.id, r.group_id, r.receipt_number, g.name AS group_name, g.currency, r.amount_minor, r.method,
              r.tx_reference, r.declared_at, r.decided_at, c.cycle_number, c.due_date::text AS due_date,
              pu.id AS president_user, pu.full_name AS president_name, pu.phone AS president_phone,
              bu.id AS beneficiary_user, bu.full_name AS beneficiary_name, bu.phone AS beneficiary_phone
       FROM remittances r
       JOIN groups g ON g.id = r.group_id
       JOIN cycles c ON c.id = r.cycle_id
       JOIN memberships pm ON pm.id = r.payer_membership_id JOIN users pu ON pu.id = pm.user_id
       JOIN memberships bm ON bm.id = r.receiver_membership_id JOIN users bu ON bu.id = bm.user_id
       WHERE r.id = $1`,
      [remittanceId],
    );
    const r = rows[0];
    if (!r || !(await activeMembership(this.db, userId, r.group_id))) throw new NotFoundException('Remise introuvable.');
    if (!r.receipt_number) throw new ConflictException("Pas encore de reçu : la remise n'est pas confirmée.");
    const { receiptNumber, audit, qrPayload } = await receiptProof(this.db, {
      table: 'remittances',
      id: r.id,
      groupId: r.group_id,
      number: r.receipt_number,
    });
    // Chacun ne voit que son propre numéro
    const beneficiary = { fullName: r.beneficiary_name, phone: userId === r.beneficiary_user ? r.beneficiary_phone : null };
    return {
      receiptNumber,
      remittanceId: r.id,
      groupId: r.group_id,
      groupName: r.group_name,
      cycleNumber: r.cycle_number,
      dueDate: r.due_date,
      currency: r.currency,
      amountMinor: Number(r.amount_minor),
      method: r.method,
      txReference: r.tx_reference,
      payer: { fullName: r.president_name, phone: userId === r.president_user ? r.president_phone : null },
      beneficiary,
      receivedBy: { fullName: r.beneficiary_name },
      witness: null,
      declaredAt: r.declared_at.toISOString(),
      confirmedAt: r.decided_at!.toISOString(),
      audit,
      qrPayload,
    };
  }
}
