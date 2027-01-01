import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';

/**
 * Litiges sur une cotisation, ou sur la remise du président au bénéficiaire (spec/president-collecteur.md).
 * L'équipe peut rejeter une cotisation déclarée ou noter un avis, jamais confirmer un paiement.
 */
@Injectable()
export class DisputesService {
  constructor(private readonly db: Db) {}

  async list(staff: StaffMember, status: string) {
    const { rows } = await this.db.query<{
      id: string;
      status: string;
      reason: string;
      resolution_note: string | null;
      opened_at: Date;
      resolved_at: Date | null;
      kind: 'contribution' | 'remittance';
      payment_id: string;
      payment_status: string;
      amount: string;
      currency: string;
      method: string;
      tx_reference: string | null;
      declared_at: Date;
      group_id: string;
      group_name: string;
      cycle_number: number;
      payer: string;
      payer_phone: string;
      receiver: string;
      receiver_phone: string;
      opened_by: string;
    }>(
      `SELECT d.id, d.status, d.reason, d.resolution_note, d.opened_at, d.resolved_at,
              k.kind, k.id AS payment_id, k.status AS payment_status, k.amount_minor AS amount, g.currency,
              k.method, k.tx_reference, k.declared_at, g.id AS group_id, g.name AS group_name, c.cycle_number,
              pu.full_name AS payer, pu.phone AS payer_phone, ru.full_name AS receiver, ru.phone AS receiver_phone,
              ou.full_name AS opened_by
       FROM disputes d
       JOIN LATERAL (
         SELECT 'contribution' AS kind, id, status::text AS status, amount_minor, method, tx_reference, declared_at,
                group_id, cycle_id, payer_membership_id, receiver_membership_id
         FROM contributions WHERE id = d.contribution_id
         UNION ALL
         SELECT 'remittance', id, status::text, amount_minor, method, tx_reference, declared_at,
                group_id, cycle_id, payer_membership_id, receiver_membership_id
         FROM remittances WHERE id = d.remittance_id
       ) k ON true
       JOIN groups g ON g.id = k.group_id
       JOIN cycles c ON c.id = k.cycle_id
       JOIN memberships pm ON pm.id = k.payer_membership_id JOIN users pu ON pu.id = pm.user_id
       JOIN memberships rm ON rm.id = k.receiver_membership_id JOIN users ru ON ru.id = rm.user_id
       JOIN memberships om ON om.id = d.opened_by JOIN users ou ON ou.id = om.user_id
       WHERE ($1 = '' OR d.status::text = $1)
       ORDER BY d.opened_at DESC LIMIT 100`,
      [status],
    );
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      reason: r.reason,
      resolutionNote: r.resolution_note,
      openedAt: iso(r.opened_at),
      resolvedAt: iso(r.resolved_at),
      openedBy: r.opened_by,
      // Cotisation d'un membre, ou somme remise par le président
      kind: r.kind,
      payment: {
        id: r.payment_id,
        status: r.payment_status,
        amountMinor: Number(r.amount),
        currency: r.currency,
        method: r.method,
        txReference: r.tx_reference,
        declaredAt: iso(r.declared_at),
      },
      group: { id: r.group_id, name: r.group_name, cycleNumber: r.cycle_number },
      payer: { fullName: r.payer, phone: visiblePhone(staff, r.payer_phone) },
      receiver: { fullName: r.receiver, phone: visiblePhone(staff, r.receiver_phone) },
    }));
  }

  /**
   * Décision de l'équipe sur un litige ouvert (motif obligatoire, inscrit dans le journal du groupe) :
   *   reject : la déclaration est rejetée ; le payeur peut en faire une nouvelle (vrai ID de transaction) ;
   *            (jamais une remise : elle attend la réponse du bénéficiaire) ;
   *   note   : avis consultatif ajouté au litige, qui reste ouvert (les parties s'accordent).
   * Confirmer un paiement reste réservé au bénéficiaire : l'équipe ne voit pas l'argent.
   */
  async decideDispute(staff: StaffMember, disputeId: string, decision: 'reject' | 'note', note: string) {
    if (note.trim().length < 5) throw new BadRequestException('Expliquez la décision (au moins quelques mots).');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const { rows } = await q.query<{ status: string; contribution_id: string | null; remittance_id: string | null; group_id: string; payment_status: string }>(
        `SELECT d.status, d.contribution_id, d.remittance_id, coalesce(k.group_id, r.group_id) AS group_id,
                coalesce(k.status::text, r.status::text) AS payment_status
         FROM disputes d LEFT JOIN contributions k ON k.id = d.contribution_id LEFT JOIN remittances r ON r.id = d.remittance_id
         WHERE d.id = $1 FOR UPDATE OF d`,
        [disputeId],
      );
      const d = rows[0];
      if (!d) throw new NotFoundException('Litige introuvable.');
      if (d.status !== 'open') throw new ConflictException('Ce litige est déjà clos.');
      if (decision === 'reject') {
        if (d.remittance_id) {
          throw new ConflictException('Une remise ne se rejette pas : seul le bénéficiaire du tour dit s\'il a reçu la somme.');
        }
        if (d.payment_status === 'confirmed') {
          throw new ConflictException('Le bénéficiaire a déjà confirmé ce paiement : il ne peut plus être rejeté.');
        }
        await q.query(`UPDATE contributions SET status = 'rejected' WHERE id = $1`, [d.contribution_id]);
        await q.query(
          `UPDATE disputes SET status = 'resolved_rejected', resolution_note = $2, resolved_at = now(), resolved_by_staff = $3
           WHERE id = $1`,
          [disputeId, note.trim(), staff.id],
        );
      } else {
        await q.query(`UPDATE disputes SET resolution_note = $2, resolved_by_staff = $3 WHERE id = $1`, [
          disputeId,
          note.trim(),
          staff.id,
        ]);
      }
      await appendAudit(q, {
        groupId: d.group_id,
        actor: { type: 'staff', id: staff.id },
        action: decision === 'reject' ? 'staff.dispute_rejected' : 'staff.dispute_note',
        payload: {
          dispute_id: disputeId,
          ...(d.remittance_id ? { remittance_id: d.remittance_id } : { contribution_id: d.contribution_id }),
          note: note.trim(),
        },
      });
      return { decision };
    });
  }
}
