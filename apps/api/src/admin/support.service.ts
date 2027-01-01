import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import { SMS_SENDER, type SmsSender } from '../infra/sms.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';

/** Renvois de SMS par l'équipe : au plus 3 par membre et par jour (chaque SMS est payé). */
export const MAX_RESENDS_PER_DAY = 3;

/** « À traiter » : la file du support, les notes de suivi, le renvoi de SMS et le déblocage de PIN. */
@Injectable()
export class SupportService {
  constructor(
    private readonly db: Db,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
  ) {}

  /** Tout ce qui attend une personne de l'équipe, du plus urgent au moins urgent. */
  async inbox(staff: StaffMember) {
    const [disputes, pinLocked, pinResets, smsFailed, suspended, followUps] = await Promise.all([
      this.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM disputes WHERE status = 'open'`),
      this.db.query<{ id: string; full_name: string; phone: string; pin_locked_until: Date }>(
        `SELECT id, full_name, phone, pin_locked_until FROM users
         WHERE pin_locked_until > now() ORDER BY pin_locked_until LIMIT 20`,
      ),
      this.db.query<{ id: string; user_id: string; full_name: string; phone: string; created_at: Date; expires_at: Date }>(
        `SELECT r.id, r.user_id, u.full_name, u.phone, r.created_at, r.expires_at
         FROM pin_reset_requests r JOIN users u ON u.id = r.user_id
         WHERE r.status = 'pending' AND r.expires_at > now() ORDER BY r.created_at LIMIT 20`,
      ),
      this.db.query<{ id: string; user_id: string; full_name: string; phone: string; template: string; error: string | null; created_at: Date }>(
        `SELECT n.id, n.user_id, u.full_name, u.phone, n.template, n.error, n.created_at
         FROM notifications n JOIN users u ON u.id = n.user_id
         WHERE n.status = 'failed' AND n.created_at > now() - interval '7 days'
         ORDER BY n.created_at DESC LIMIT 20`,
      ),
      this.db.query<{ id: string; name: string; suspended_reason: string | null }>(
        `SELECT id, name, suspended_reason FROM groups WHERE status = 'suspended' ORDER BY created_at DESC LIMIT 20`,
      ),
      this.db.query<{ id: string; user_id: string; full_name: string; body: string; staff_name: string; created_at: Date }>(
        `SELECT n.id, n.user_id, u.full_name, n.body, s.full_name AS staff_name, n.created_at
         FROM support_notes n JOIN users u ON u.id = n.user_id JOIN staff s ON s.id = n.staff_id
         WHERE n.follow_up AND NOT EXISTS (SELECT 1 FROM support_notes c WHERE c.closes = n.id)
         ORDER BY n.created_at LIMIT 20`,
      ),
    ]);
    const counts = {
      followUps: followUps.rowCount ?? 0,
      disputesOpen: disputes.rows[0].n,
      pinLocked: pinLocked.rowCount ?? 0,
      pinResetsPending: pinResets.rowCount ?? 0,
      smsFailed: smsFailed.rowCount ?? 0,
      groupsSuspended: suspended.rowCount ?? 0,
    };
    return {
      counts: { ...counts, total: Object.values(counts).reduce((a, b) => a + b, 0) },
      pinLocked: pinLocked.rows.map((r) => ({
        userId: r.id,
        fullName: r.full_name,
        phone: visiblePhone(staff, r.phone),
        lockedUntil: iso(r.pin_locked_until),
      })),
      pinResets: pinResets.rows.map((r) => ({
        requestId: r.id,
        userId: r.user_id,
        fullName: r.full_name,
        phone: visiblePhone(staff, r.phone),
        createdAt: iso(r.created_at),
        expiresAt: iso(r.expires_at),
        // Plus de 24 h sans réponse du garant : la personne a sans doute besoin d'aide
        waitingLong: Date.now() - r.created_at.getTime() > 24 * 3600_000,
      })),
      smsFailed: smsFailed.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        fullName: r.full_name,
        phone: visiblePhone(staff, r.phone),
        template: r.template,
        error: r.error,
        createdAt: iso(r.created_at),
      })),
      groupsSuspended: suspended.rows.map((r) => ({ id: r.id, name: r.name, reason: r.suspended_reason })),
      followUps: followUps.rows.map((r) => ({
        noteId: r.id,
        userId: r.user_id,
        fullName: r.full_name,
        body: r.body,
        staff: r.staff_name,
        createdAt: iso(r.created_at),
      })),
    };
  }

  /**
   * Note interne sur un membre. « À suivre » la fait apparaître dans « À traiter » ;
   * une note qui en clôture une autre (closes) la retire. Les notes ne se modifient pas.
   * Le journal garde la trace de l'ajout, pas le texte (qui peut contenir des détails personnels).
   */
  async addNote(staff: StaffMember, userId: string, body: string, followUp: boolean, closes: string | null) {
    const text = body.trim();
    if (text.length < 3) throw new BadRequestException('Écrivez la note.');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const user = await q.query('SELECT 1 FROM users WHERE id = $1', [userId]);
      if (user.rowCount !== 1) throw new NotFoundException('Utilisateur introuvable.');
      if (closes) {
        const open = await q.query(
          `SELECT 1 FROM support_notes n WHERE n.id = $1 AND n.user_id = $2 AND n.follow_up
             AND NOT EXISTS (SELECT 1 FROM support_notes c WHERE c.closes = n.id)`,
          [closes, userId],
        );
        if (open.rowCount !== 1) throw new ConflictException('Ce suivi est déjà clos ou introuvable.');
      }
      // Deux clôtures simultanées : l'index unique sur « closes » n'en laisse passer qu'une
      const { rows } = await q
        .query<{ id: string; created_at: Date }>(
          `INSERT INTO support_notes (user_id, staff_id, body, follow_up, closes) VALUES ($1, $2, $3, $4, $5)
           RETURNING id, created_at`,
          [userId, staff.id, text, closes ? false : followUp, closes],
        )
        .catch((e: { code?: string }) => {
          if (e.code === '23505') throw new ConflictException('Ce suivi est déjà clos ou introuvable.');
          throw e;
        });
      await appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: closes ? 'staff.follow_up_closed' : 'staff.support_note',
        payload: { user_id: userId, note_id: rows[0].id, closes },
      });
      return { id: rows[0].id, createdAt: iso(rows[0].created_at) };
    });
  }

  /**
   * Renvoie un rappel de cotisation dont l'envoi a échoué. Jamais un code de connexion :
   * il n'est pas conservé, et la personne en redemande un dans l'app.
   * Un seul renvoi par SMS en échec, au plus MAX_RESENDS_PER_DAY par membre et par jour.
   */
  async resendSms(staff: StaffMember, notificationId: string) {
    const { rows } = await this.db.query<{
      user_id: string;
      phone: string;
      is_blocked: boolean;
      template: string;
      status: string;
      payload: { cycle_id?: string; membership_id?: string; message?: string } | null;
    }>(
      `SELECT n.user_id, u.phone, u.is_blocked, n.template, n.status, n.payload
       FROM notifications n JOIN users u ON u.id = n.user_id WHERE n.id = $1`,
      [notificationId],
    );
    const n = rows[0];
    if (!n) throw new NotFoundException('SMS introuvable.');
    if (n.status !== 'failed') throw new ConflictException("Ce SMS n'est pas en échec.");
    if (n.template !== 'contribution_reminder' || !n.payload?.message) {
      throw new ConflictException('Seuls les rappels de cotisation peuvent être renvoyés.');
    }
    if (n.is_blocked) throw new ConflictException('Ce compte est bloqué.');
    const still = await this.db.query(
      `SELECT 1 FROM cycles c WHERE c.id = $1 AND c.status IN ('open', 'upcoming')
         -- Ne jamais renvoyer un numéro de collecte déclaré perdu
         AND NOT EXISTS (SELECT 1 FROM collection_accounts a
                         WHERE a.group_id = c.group_id AND a.status = 'lost' AND position(a.phone IN $3) > 0)
         AND NOT EXISTS (SELECT 1 FROM contributions k
                         WHERE k.cycle_id = c.id AND k.payer_membership_id = $2 AND k.status <> 'rejected')`,
      [n.payload.cycle_id, n.payload.membership_id, n.payload.message],
    );
    if (still.rowCount !== 1) throw new ConflictException('Ce rappel ne sert plus : le paiement est déclaré ou le tour est clos.');
    const today = await this.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notifications
       WHERE user_id = $1 AND dedupe_key LIKE 'resend:%' AND created_at > now() - interval '1 day'`,
      [n.user_id],
    );
    if (today.rows[0].n >= MAX_RESENDS_PER_DAY) {
      throw new HttpException(`Déjà ${MAX_RESENDS_PER_DAY} renvois pour ce membre aujourd'hui.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    const claimed = await this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const ins = await q.query<{ id: string }>(
        `INSERT INTO notifications (user_id, channel, template, payload, dedupe_key)
         VALUES ($1, 'sms', $2, $3, $4) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
        [n.user_id, n.template, JSON.stringify({ ...n.payload, resend_of: notificationId }), `resend:${notificationId}`],
      );
      if (ins.rowCount !== 1) throw new ConflictException('Ce SMS a déjà été renvoyé.');
      await appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: 'staff.sms_resent',
        payload: { user_id: n.user_id, notification_id: notificationId, resend_id: ins.rows[0].id },
      });
      return ins.rows[0].id;
    });
    try {
      await this.sms.send(n.phone, n.payload.message);
      await this.db.query(`UPDATE notifications SET status = 'sent', sent_at = now() WHERE id = $1`, [claimed]);
      return { id: claimed, status: 'sent' as const };
    } catch (e) {
      await this.db.query(`UPDATE notifications SET status = 'failed', error = $2 WHERE id = $1`, [
        claimed,
        String(e).slice(0, 500),
      ]);
      return { id: claimed, status: 'failed' as const };
    }
  }

  /** PIN bloqué après 5 essais : la personne peut réessayer tout de suite (journalisé). */
  async unlockPin(staff: StaffMember, userId: string) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const { rowCount } = await q.query(
        'UPDATE users SET pin_failed_attempts = 0, pin_locked_until = NULL WHERE id = $1 AND pin_locked_until IS NOT NULL',
        [userId],
      );
      if (rowCount !== 1) throw new NotFoundException("Ce compte n'a pas de PIN bloqué.");
      await appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: 'staff.pin_unlocked',
        payload: { user_id: userId },
      });
      return { unlocked: true };
    });
  }
}
