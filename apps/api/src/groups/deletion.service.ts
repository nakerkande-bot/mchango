import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { appendAudit, Db, type Actor, type Queryable } from '../infra/database.js';
import { asLanguage, type Language } from '../infra/languages.js';
import { toGsm7 } from '../infra/sms-text.js';
import { SMS_SENDER, type SmsSender } from '../infra/sms.js';
import { requireMember } from './membership.js';

/** SMS aux autres membres : la tontine disparaît de leur application, ils doivent savoir pourquoi. */
export function deletionMessage(groupName: string, language: Language = 'fr'): string {
  const group = groupName.length > 40 ? `${groupName.slice(0, 39)}.` : groupName;
  return toGsm7(
    {
      fr: `Mchango : le président a supprimé la tontine ${group}. N'y payez rien.`,
      sw: `Mchango: rais amefuta likelemba ${group}. Usilipe chochote humo.`,
      ln: `Mchango: président alongoli likelemba ${group}. Kofuta eloko te.`,
      en: `Mchango: the president deleted the tontine ${group}. Do not pay anything into it.`,
    }[language],
  );
}

/** Pourquoi cette tontine ne peut pas être supprimée ; null si elle peut l'être (spec/suppression.md). */
export async function deletionBlocker(q: Queryable, groupId: string, status: string): Promise<string | null> {
  if (status === 'suspended') return "Tontine suspendue par l'équipe Mchango : elle ne peut pas être supprimée.";
  if (status !== 'draft' && status !== 'active') return 'Tontine terminée : son historique sert de preuve, elle ne peut pas être supprimée.';
  const { rows } = await q.query<{ paid: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM contributions WHERE group_id = $1 AND status <> 'rejected')
         OR EXISTS (SELECT 1 FROM president_fees WHERE group_id = $1 AND status <> 'rejected')
         OR EXISTS (SELECT 1 FROM remittances WHERE group_id = $1) AS paid`,
    [groupId],
  );
  return rows[0].paid ? 'Des paiements sont déjà déclarés : cette tontine ne peut plus être supprimée.' : null;
}

interface Told {
  notificationId: string;
  phone: string;
  message: string;
}

/** Le président supprime sa tontine avant tout paiement. Rien n'est effacé : elle change de statut. */
@Injectable()
export class GroupDeletionService {
  constructor(
    private readonly db: Db,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
  ) {}

  async remove(actor: Actor & { id: string }, groupId: string) {
    const told = await this.db.transaction(actor, async (q) => {
      const me = await requireMember(q, actor.id, groupId);
      if (me.role !== 'president') throw new ForbiddenException('Seul le président peut supprimer la tontine.');
      // Verrou sur le groupe : aucun paiement ne se déclare pendant la suppression (contributions.service)
      const { rows } = await q.query<{ name: string; status: string; previous_group_id: string | null }>(
        'SELECT name, status, previous_group_id FROM groups WHERE id = $1 FOR UPDATE',
        [groupId],
      );
      const g = rows[0];
      // Relu sous le verrou : une autre demande a pu la supprimer entre-temps
      await requireMember(q, actor.id, groupId);
      const blocker = await deletionBlocker(q, groupId, g.status);
      if (blocker) throw new ConflictException(blocker);

      await q.query('UPDATE invitations SET revoked_at = now() WHERE group_id = $1 AND revoked_at IS NULL', [groupId]);
      // Échanges avant tours : même ordre de verrous que l'acceptation d'un échange
      await q.query(`UPDATE turn_swaps SET status = 'cancelled', decided_at = now() WHERE group_id = $1 AND status = 'pending'`, [groupId]);
      await q.query(`UPDATE cycles SET status = 'cancelled' WHERE group_id = $1 AND status IN ('open', 'upcoming')`, [groupId]);
      const members = await q.query<{ id: string; user_id: string }>(
        `UPDATE memberships SET status = 'removed' WHERE group_id = $1 AND status = 'active' RETURNING id, user_id`,
        [groupId],
      );
      // Sans ce lien, la tontine d'avant redevient la dernière de la série et peut être relancée
      await q.query(`UPDATE groups SET status = 'deleted', previous_group_id = NULL WHERE id = $1`, [groupId]);
      await appendAudit(q, {
        groupId,
        actor,
        action: 'group.deleted',
        payload: { status_before: g.status, members: members.rows.length, previous_group_id: g.previous_group_id },
      });
      const others = members.rows.filter((m) => m.user_id !== actor.id);
      return this.queueMessages(q, groupId, g.name, others.map((m) => m.id));
    });

    // Après la validation : un SMS en échec n'annule pas la suppression
    await Promise.all(told.map((t) => this.send(t)));
    return { deleted: true };
  }

  private async queueMessages(q: Queryable, groupId: string, name: string, membershipIds: string[]): Promise<Told[]> {
    const { rows } = await q.query<{ id: string; user_id: string; phone: string; language: string }>(
      `SELECT m.id, m.user_id, u.phone, u.language FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.id = ANY($1::uuid[]) AND NOT u.is_blocked`,
      [membershipIds],
    );
    const told: Told[] = [];
    for (const m of rows) {
      const message = deletionMessage(name, asLanguage(m.language));
      const sms = await q.query<{ id: string }>(
        `INSERT INTO notifications (user_id, channel, template, payload, dedupe_key)
         VALUES ($1, 'sms', 'group_deleted', $2, $3) RETURNING id`,
        [m.user_id, JSON.stringify({ group_id: groupId, message }), `group_deleted:${m.id}`],
      );
      told.push({ notificationId: sms.rows[0].id, phone: m.phone, message });
    }
    return told;
  }

  private async send({ notificationId, phone, message }: Told) {
    try {
      await this.sms.send(phone, message);
      await this.db.query(`UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = $1`, [notificationId]);
    } catch (e) {
      await this.db.query(`UPDATE notifications SET status = 'failed', error = $2 WHERE id = $1`, [notificationId, String(e).slice(0, 500)]);
    }
  }
}
