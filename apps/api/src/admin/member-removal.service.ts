import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import { asLanguage, type Language } from '../infra/languages.js';
import { toGsm7 } from '../infra/sms-text.js';
import { SMS_SENDER, type SmsSender } from '../infra/sms.js';
import type { StaffMember } from './staff-auth.service.js';

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}.` : s);

/** SMS à la personne retirée : la tontine disparaît de son application, elle doit savoir pourquoi. */
export function removalMessage(groupName: string, reason: string, language: Language = 'fr'): string {
  const group = clip(groupName, 24);
  const why = clip(reason, 70);
  return toGsm7(
    {
      fr: `Mchango : vous n'êtes plus dans la tontine ${group}. Motif : ${why}. N'y payez plus rien.`,
      sw: `Mchango: haupo tena kwenye likelemba ${group}. Sababu: ${why}. Usilipe tena humo.`,
      ln: `Mchango: ozali lisusu te na likelemba ${group}. Ntina: ${why}. Kofuta lisusu te.`,
      en: `Mchango: you are no longer in the tontine ${group}. Reason: ${why}. Do not pay into it anymore.`,
    }[language],
  );
}

/**
 * L'équipe retire un participant d'une tontine (spec/backoffice.md), tant que personne n'y a déclaré
 * de paiement : après, quelqu'un perdrait son tour ou son argent. Son compte n'est pas touché.
 */
@Injectable()
export class MemberRemovalService {
  constructor(
    private readonly db: Db,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
  ) {}

  async remove(staff: StaffMember, groupId: string, userId: string, rawReason: string) {
    const reason = rawReason.trim();
    if (reason.length < 5) throw new BadRequestException('Indiquez le motif du retrait.');
    const actor = { type: 'staff' as const, id: staff.id };

    const done = await this.db.transaction(actor, async (q) => {
      // Verrou sur le groupe : aucun paiement ne se déclare pendant le retrait (contributions.service)
      const group = await q.query<{ name: string; status: string }>(
        'SELECT name, status FROM groups WHERE id = $1 FOR UPDATE',
        [groupId],
      );
      const g = group.rows[0];
      if (!g) throw new NotFoundException('Groupe introuvable.');
      if (g.status === 'suspended') throw new ConflictException("Réactivez d'abord la tontine, puis retirez le participant.");
      if (g.status !== 'draft' && g.status !== 'active') throw new ConflictException('Cette tontine est terminée.');

      const member = await q.query<{ id: string; role: string; full_name: string; phone: string; language: string }>(
        `SELECT m.id, m.role, u.full_name, u.phone, u.language
         FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.group_id = $1 AND m.user_id = $2 AND m.status = 'active'`,
        [groupId, userId],
      );
      const m = member.rows[0];
      if (!m) throw new NotFoundException("Cette personne n'est pas dans la tontine.");
      if (m.role === 'president') {
        throw new ConflictException('Le président ne peut pas être retiré de sa tontine : suspendez-la plutôt.');
      }

      let cancelledTurn: number | null = null;
      if (g.status === 'draft') {
        // Comme un départ : le président fixe de nouveau l'ordre, et chacun signe le nouveau règlement
        await q.query('UPDATE memberships SET turn_order = NULL WHERE group_id = $1 AND turn_order IS NOT NULL', [groupId]);
      } else {
        // Échanges avant tours : même ordre de verrous que l'acceptation d'un échange
        await q.query(
          `UPDATE turn_swaps SET status = 'cancelled', decided_at = now()
           WHERE group_id = $1 AND status = 'pending' AND $2 IN (requester_membership_id, target_membership_id)`,
          [groupId, m.id],
        );
        // Numéro de collecte proposé : la majorité change avec le nombre de membres, le président le proposera de nouveau
        await q.query(
          `UPDATE collection_account_proposals SET status = 'cancelled', decided_at = now()
           WHERE group_id = $1 AND status = 'pending'`,
          [groupId],
        );
        await q.query('SELECT 1 FROM cycles WHERE group_id = $1 ORDER BY cycle_number FOR UPDATE', [groupId]);
        const state = await q.query<{ paid: boolean; members: number }>(
          `SELECT EXISTS (SELECT 1 FROM contributions WHERE group_id = $1 AND status <> 'rejected')
                  OR EXISTS (SELECT 1 FROM president_fees WHERE group_id = $1 AND status::text <> 'rejected') AS paid,
                  (SELECT count(*)::int FROM memberships WHERE group_id = $1 AND status = 'active') AS members`,
          [groupId],
        );
        if (state.rows[0].paid) {
          throw new ConflictException(
            'Des paiements sont déjà déclarés dans cette tontine : on ne peut plus retirer un participant.',
          );
        }
        if (state.rows[0].members <= 2) {
          throw new ConflictException('Il ne resterait qu’un seul membre : suspendez plutôt la tontine.');
        }
        // Son tour est annulé ; les dates des autres ne changent pas
        const turn = await q.query<{ cycle_number: number }>(
          `UPDATE cycles SET status = 'cancelled'
           WHERE group_id = $1 AND beneficiary_membership_id = $2 AND status IN ('open', 'upcoming')
           RETURNING cycle_number`,
          [groupId, m.id],
        );
        cancelledTurn = turn.rows[0]?.cycle_number ?? null;
        await q.query(
          `UPDATE cycles SET status = 'open'
           WHERE group_id = $1 AND cycle_number =
                 (SELECT min(cycle_number) FROM cycles WHERE group_id = $1 AND status = 'upcoming')
             AND NOT EXISTS (SELECT 1 FROM cycles WHERE group_id = $1 AND status = 'open')`,
          [groupId],
        );
      }
      await q.query(`UPDATE memberships SET status = 'removed' WHERE id = $1`, [m.id]);
      await appendAudit(q, {
        groupId,
        actor,
        action: 'staff.member_removed',
        payload: { group_id: groupId, user_id: userId, membership_id: m.id, member_name: m.full_name, reason, cancelled_turn: cancelledTurn },
      });
      const message = removalMessage(g.name, reason, asLanguage(m.language));
      const sms = await q.query<{ id: string }>(
        `INSERT INTO notifications (user_id, channel, template, payload, dedupe_key)
         VALUES ($1, 'sms', 'member_removed', $2, $3) RETURNING id`,
        [userId, JSON.stringify({ group_id: groupId, message }), `member_removed:${m.id}`],
      );
      return { cancelledTurn, phone: m.phone, message, notificationId: sms.rows[0].id };
    });

    // Après la validation : un SMS en échec n'annule pas le retrait, l'équipe le voit et peut appeler
    let smsSent = true;
    try {
      await this.sms.send(done.phone, done.message);
      await this.db.query(`UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = $1`, [done.notificationId]);
    } catch (e) {
      smsSent = false;
      await this.db.query(`UPDATE notifications SET status = 'failed', error = $2 WHERE id = $1`, [
        done.notificationId,
        String(e).slice(0, 500),
      ]);
    }
    return { removed: true, cancelledTurn: done.cancelledTurn, smsSent };
  }
}
