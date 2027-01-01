import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Db, type Actor } from '../infra/database.js';
import { activeMembership } from '../groups/membership.js';
import { CONTRIBUTION_COLUMNS, toContribution, type ContributionRow } from './contribution.js';

/** Délai laissé au président pour répondre à « J'ai payé ». */
export const REPORT_AFTER_HOURS = 48;

/** Le président collecte mais ne répond pas : le payeur signale son paiement (spec/president-collecteur.md). */
@Injectable()
export class PaymentReportsService {
  constructor(private readonly db: Db) {}

  /** Ouvre un litige, visible du groupe. Le paiement n'est ni confirmé ni rejeté : le président peut encore répondre. */
  async report(actor: Actor & { id: string }, contributionId: string, reason: string) {
    return this.db.transaction(actor, async (q) => {
      const found = await q.query<ContributionRow>(
        `SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE id = $1 FOR UPDATE`,
        [contributionId],
      );
      const c = found.rows[0];
      const me = c ? await activeMembership(q, actor.id, c.group_id) : null;
      if (!c || !me) throw new NotFoundException('Cotisation introuvable.');
      if (me.id !== c.payer_membership_id) throw new ForbiddenException('Seul le payeur signale son paiement.');
      const { rows } = await q.query<{ collects: boolean; answered: boolean; waited: boolean }>(
        `SELECT g.payout_mode = 'president' AS collects,
                EXISTS (SELECT 1 FROM confirmations f WHERE f.contribution_id = k.id
                          AND f.confirmed_by = k.receiver_membership_id) AS answered,
                k.declared_at <= now() - make_interval(hours => $2) AS waited
         FROM contributions k JOIN groups g ON g.id = k.group_id WHERE k.id = $1`,
        [c.id, REPORT_AFTER_HOURS],
      );
      const k = rows[0];
      if (!k.collects) throw new ConflictException('Ce signalement existe seulement quand le président collecte.');
      if (c.status !== 'declared' || k.answered) throw new ConflictException('Ce paiement a déjà reçu une réponse.');
      if (!k.waited) {
        throw new ConflictException(`Laissez ${REPORT_AFTER_HOURS} heures au président pour répondre avant de signaler.`);
      }
      await q.query('INSERT INTO disputes (contribution_id, opened_by, reason) VALUES ($1, $2, $3)', [c.id, me.id, reason]);
      await q.query(`UPDATE contributions SET status = 'disputed' WHERE id = $1`, [c.id]);
      return toContribution({ ...c, status: 'disputed' });
    });
  }
}
