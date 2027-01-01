import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db, isUniqueViolation, type Actor, type Queryable } from '../infra/database.js';
import { activeMembership, requireMember } from '../groups/membership.js';
import type { PayMethod } from './contribution.js';
import { closeCycleIfComplete } from './cycle-closing.js';
import { findCycle } from './cycle-lookup.js';
import { normalizeTxReference } from './tx-reference.js';

type UserActor = Actor & { id: string };

/** Au-delà, le groupe voit « Remise en retard ». */
const LATE_AFTER_HOURS = 48;

interface RemittanceRow {
  id: string;
  group_id: string;
  cycle_id: string;
  payer_membership_id: string;
  receiver_membership_id: string;
  amount_minor: string;
  method: PayMethod;
  tx_reference: string | null;
  status: 'declared' | 'disputed' | 'confirmed';
  note: string | null;
  declared_at: Date;
  decided_at: Date | null;
}

const COLUMNS = `id, group_id, cycle_id, payer_membership_id, receiver_membership_id, amount_minor, method,
  tx_reference, status, note, declared_at, decided_at`;

const toRemittance = (r: RemittanceRow) => ({
  id: r.id,
  payerMembershipId: r.payer_membership_id,
  receiverMembershipId: r.receiver_membership_id,
  amountMinor: Number(r.amount_minor),
  method: r.method,
  txReference: r.tx_reference,
  status: r.status,
  note: r.note,
  declaredAt: r.declared_at.toISOString(),
  decidedAt: r.decided_at?.toISOString() ?? null,
});

/**
 * Remise de la somme par le président à la personne dont c'est le tour (spec/president-collecteur.md).
 * Hors de Mchango : on enregistre que le président dit avoir remis, et que le bénéficiaire dit avoir
 * reçu. Personne ne répond à la place du bénéficiaire.
 */
@Injectable()
export class RemittancesService {
  constructor(private readonly db: Db) {}

  /** Où en est la remise de ce tour ; null s'il n'y en a pas (paiement direct, ou tour du président). */
  async forCycle(q: Queryable, cycleId: string) {
    const { rows } = await q.query<{
      president: string;
      amount: string;
      ready: boolean;
      ready_since: Date | null;
      late: boolean;
    }>(
      `WITH turn AS (
         SELECT turn_receiver(c) AS president, c.status,
                g.contribution_amount_minor * (expected_payers(c) + 1) AS amount,
                (SELECT count(*) FROM contributions k WHERE k.cycle_id = c.id AND k.status = 'confirmed') >= expected_payers(c) AS all_paid,
                -- Le plus tardif : le début du tour, ou la dernière réponse qui a confirmé un paiement
                greatest(c.opened_at, (SELECT max(f.confirmed_at) FROM contributions k
                                       JOIN confirmations f ON f.contribution_id = k.id AND f.decision IN ('confirm', 'witness')
                                       WHERE k.cycle_id = c.id AND k.status = 'confirmed')) AS since
         FROM cycles c JOIN groups g ON g.id = c.group_id
         WHERE c.id = $1 AND needs_remittance(c) AND c.status <> 'cancelled'
       )
       SELECT president, amount, all_paid AND status <> 'upcoming' AS ready,
              CASE WHEN all_paid AND status <> 'upcoming' THEN since END AS ready_since,
              coalesce(all_paid AND status = 'open' AND since < now() - make_interval(hours => $2), false) AS late
       FROM turn`,
      [cycleId, LATE_AFTER_HOURS],
    );
    const t = rows[0];
    if (!t) return null;
    const given = await q.query<RemittanceRow>(`SELECT ${COLUMNS} FROM remittances WHERE cycle_id = $1`, [cycleId]);
    return {
      presidentMembershipId: t.president,
      amountMinor: Number(t.amount),
      // Tous les paiements sont confirmés et le tour a commencé : le président peut remettre
      ready: t.ready,
      readySince: t.ready_since?.toISOString() ?? null,
      late: t.late && given.rows.length === 0,
      payment: given.rows[0] ? toRemittance(given.rows[0]) : null,
    };
  }

  /** Le président dit « J'ai remis » : la somme entière, en une fois. */
  async declare(
    actor: UserActor,
    groupId: string,
    cycleNumber: number,
    input: { method: PayMethod; txReference?: string; offlineId: string },
  ) {
    return this.db
      .transaction(actor, async (q) => {
        const group = await q.query<{ status: string }>('SELECT status FROM groups WHERE id = $1 FOR SHARE', [groupId]);
        const me = await requireMember(q, actor.id, groupId);
        if (me.role !== 'president') throw new ForbiddenException('Seul le président déclare la remise.');
        const cycle = await findCycle(q, groupId, cycleNumber);
        // Un échange de tour ne change pas le bénéficiaire pendant que la remise se déclare
        await q.query('SELECT 1 FROM cycles WHERE id = $1 FOR UPDATE', [cycle.id]);

        const replay = await q.query<RemittanceRow>(`SELECT ${COLUMNS} FROM remittances WHERE offline_id = $1`, [input.offlineId]);
        if (replay.rows[0]) {
          if (replay.rows[0].cycle_id !== cycle.id) throw new ConflictException('Identifiant de déclaration déjà utilisé.');
          return { ...toRemittance(replay.rows[0]), replayed: true };
        }
        if (group.rows[0].status !== 'active') throw new ConflictException("La tontine n'est pas en cours.");
        const turn = await this.forCycle(q, cycle.id);
        if (!turn) throw new ConflictException("Ce tour n'a pas de remise à faire.");
        if (turn.payment) throw new ConflictException('La remise de ce tour est déjà déclarée.');
        if (!turn.ready) {
          const { rows } = await q.query<{ status: string }>('SELECT status FROM cycles WHERE id = $1', [cycle.id]);
          throw new ConflictException(
            rows[0].status === 'upcoming'
              ? "Ce tour n'a pas encore commencé : le tour précédent doit d'abord être terminé."
              : 'Attendez que tous les paiements du tour soient confirmés avant de remettre la somme.',
          );
        }

        const tx = input.method === 'cash' ? null : normalizeTxReference(input.txReference ?? '');
        if (input.method !== 'cash' && !tx) {
          throw new BadRequestException(
            "L'ID de transaction est obligatoire pour un paiement mobile money (5 à 30 lettres ou chiffres).",
          );
        }
        const { rows } = await q.query<RemittanceRow>(
          `INSERT INTO remittances (group_id, cycle_id, payer_membership_id, receiver_membership_id, amount_minor,
                                    method, tx_reference, offline_id)
           SELECT c.group_id, c.id, $2, c.beneficiary_membership_id, $3, $4, $5, $6 FROM cycles c WHERE c.id = $1
           RETURNING ${COLUMNS}`,
          [cycle.id, me.id, turn.amountMinor, input.method, tx, input.offlineId],
        );
        return { ...toRemittance(rows[0]), replayed: false };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_remittance_txref')) {
          throw new ConflictException('Cet ID de transaction a déjà été utilisé pour un autre paiement.');
        }
        throw e;
      });
  }

  /** Le bénéficiaire dit « J'ai reçu » (le tour se termine), ou conteste avec un motif (le tour reste ouvert). */
  async decide(actor: UserActor, remittanceId: string, input: { decision: 'confirm' | 'dispute'; note?: string }) {
    return this.db.transaction(actor, async (q) => {
      const found = await q.query<RemittanceRow>(`SELECT ${COLUMNS} FROM remittances WHERE id = $1 FOR UPDATE`, [remittanceId]);
      const r = found.rows[0];
      const me = r ? await activeMembership(q, actor.id, r.group_id) : null;
      if (!r || !me) throw new NotFoundException('Remise introuvable.');
      if (me.id !== r.receiver_membership_id) {
        throw new ForbiddenException('Seul le bénéficiaire du tour répond à la remise.');
      }
      if (r.status === 'confirmed') throw new ConflictException('Vous avez déjà confirmé avoir reçu cette somme.');
      const note = input.note?.trim() || null;
      if (input.decision === 'dispute') {
        if (r.status === 'disputed') throw new ConflictException('Vous avez déjà contesté cette remise.');
        if (!note) throw new BadRequestException('Expliquez la contestation.');
      }
      const { rows } = await q.query<RemittanceRow>(
        `UPDATE remittances SET status = $2::remittance_status, note = coalesce($3, note), decided_at = now(),
                -- Même suite de numéros que les cotisations (spec/receipts.md)
                receipt_number = CASE WHEN $2::remittance_status = 'confirmed' THEN nextval('receipt_number_seq') END
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [r.id, input.decision === 'confirm' ? 'confirmed' : 'disputed', note],
      );
      // Le litige suit la réponse du bénéficiaire ; l'équipe le voit et peut donner un avis, rien de plus
      if (input.decision === 'dispute') {
        await q.query('INSERT INTO disputes (remittance_id, opened_by, reason) VALUES ($1, $2, $3)', [r.id, me.id, note]);
      } else {
        await q.query(
          `UPDATE disputes SET status = 'resolved_confirmed', resolved_at = now() WHERE remittance_id = $1 AND status = 'open'`,
          [r.id],
        );
      }
      const cycleStatus = input.decision === 'confirm' ? await closeCycleIfComplete(q, r.cycle_id) : null;
      return { ...toRemittance(rows[0]), cycleStatus };
    });
  }
}
