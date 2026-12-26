import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';
import { AuditLogService } from './audit-log.service.js';

/** Fiche d'un membre : recherche, blocage du compte, appareils. */
@Injectable()
export class MembersService {
  constructor(
    private readonly db: Db,
    private readonly audit: AuditLogService,
  ) {}

  async searchUsers(staff: StaffMember, q: string, page = 1) {
    const digits = q.replace(/\D/g, '');
    const { rows } = await this.db.query<{
      id: string;
      full_name: string;
      phone: string;
      is_blocked: boolean;
      created_at: Date;
      groups: number;
    }>(
      `SELECT u.id, u.full_name, u.phone, u.is_blocked, u.created_at,
              (SELECT count(*)::int FROM memberships m WHERE m.user_id = u.id AND m.status = 'active') AS groups
       FROM users u
       WHERE $1 = '' OR u.full_name ILIKE '%' || $1 || '%' OR ($2 <> '' AND u.phone LIKE '%' || $2 || '%')
       ORDER BY u.created_at DESC, u.id LIMIT 50 OFFSET $3`,
      [q.trim(), digits.length >= 4 ? digits : '', (page - 1) * 50],
    );
    return rows.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      phone: visiblePhone(staff, r.phone),
      isBlocked: r.is_blocked,
      createdAt: iso(r.created_at),
      groups: r.groups,
    }));
  }

  async user(staff: StaffMember, userId: string) {
    const u = await this.db.query<{
      id: string;
      full_name: string;
      phone: string;
      language: string;
      is_blocked: boolean;
      blocked_reason: string | null;
      pin_locked_until: Date | null;
      created_at: Date;
      photo_version: string | null;
      photo_removed: string | null;
    }>(
      `SELECT u.id, u.full_name, u.phone, u.language, u.is_blocked, u.blocked_reason, u.pin_locked_until, u.created_at,
              left(ph.sha256, 12) AS photo_version, ph.removed_reason AS photo_removed
       FROM users u LEFT JOIN user_photos ph ON ph.user_id = u.id WHERE u.id = $1`,
      [userId],
    );
    if (!u.rows[0]) throw new NotFoundException('Utilisateur introuvable.');
    const [devices, memberships, events, sms, notes] = await Promise.all([
      this.db.query<{ id: string; created_at: Date; last_seen_at: Date | null; revoked_at: Date | null }>(
        'SELECT id, created_at, last_seen_at, revoked_at FROM devices WHERE user_id = $1 ORDER BY created_at DESC',
        [userId],
      ),
      this.db.query<{ group_id: string; name: string; group_status: string; role: string; status: string }>(
        `SELECT g.id AS group_id, g.name, g.status AS group_status, m.role, m.status
         FROM memberships m JOIN groups g ON g.id = m.group_id WHERE m.user_id = $1 ORDER BY m.joined_at DESC`,
        [userId],
      ),
      // Hors groupe : sa propre chaîne, plus les événements qui le concernent dans les autres
      // (équipe, système, ancienne chaîne « global »). Les deux branches utilisent un index.
      this.db.query<{ chain_id: string; seq: string; action: string; created_at: Date; actor_type: string }>(
        `(SELECT chain_id, seq, action, created_at, actor_type FROM audit_log WHERE chain_id = 'user:' || $1)
         UNION
         (SELECT chain_id, seq, action, created_at, actor_type FROM audit_log
          WHERE chain_id NOT LIKE 'group:%' AND payload::jsonb ->> 'user_id' = $1)
         ORDER BY created_at DESC LIMIT 30`,
        [userId],
      ),
      this.db.query<{
        id: string;
        template: string;
        status: string;
        error: string | null;
        created_at: Date;
        sent_at: Date | null;
        resend_of: string | null;
        resent: boolean;
      }>(
        `SELECT n.id, n.template, n.status, n.error, n.created_at, n.sent_at, n.payload ->> 'resend_of' AS resend_of,
                EXISTS (SELECT 1 FROM notifications r WHERE r.dedupe_key = 'resend:' || n.id) AS resent
         FROM notifications n WHERE n.user_id = $1 ORDER BY n.created_at DESC LIMIT 30`,
        [userId],
      ),
      this.db.query<{ id: string; body: string; follow_up: boolean; closes: string | null; closed: boolean; staff_name: string; created_at: Date }>(
        `SELECT n.id, n.body, n.follow_up, n.closes, s.full_name AS staff_name, n.created_at,
                EXISTS (SELECT 1 FROM support_notes c WHERE c.closes = n.id) AS closed
         FROM support_notes n JOIN staff s ON s.id = n.staff_id WHERE n.user_id = $1 ORDER BY n.created_at DESC LIMIT 100`,
        [userId],
      ),
    ]);
    const r = u.rows[0];
    return {
      id: r.id,
      fullName: r.full_name,
      phone: visiblePhone(staff, r.phone),
      language: r.language,
      isBlocked: r.is_blocked,
      blockedReason: r.blocked_reason,
      pinLockedUntil: iso(r.pin_locked_until),
      createdAt: iso(r.created_at),
      // Photo de profil : sa version (null sans photo), et le motif si l'équipe l'a retirée
      photoVersion: r.photo_version,
      photoRemoved: r.photo_removed,
      devices: devices.rows.map((d) => ({
        id: d.id,
        createdAt: iso(d.created_at),
        lastSeenAt: iso(d.last_seen_at),
        revokedAt: iso(d.revoked_at),
      })),
      memberships: memberships.rows.map((m) => ({
        groupId: m.group_id,
        groupName: m.name,
        groupStatus: m.group_status,
        role: m.role,
        status: m.status,
      })),
      events: events.rows.map((e) => ({
        chainId: e.chain_id,
        seq: Number(e.seq),
        action: e.action,
        actorType: e.actor_type,
        createdAt: iso(e.created_at),
      })),
      sms: sms.rows.map((s) => ({
        id: s.id,
        template: s.template,
        status: s.status,
        error: s.error,
        createdAt: iso(s.created_at),
        sentAt: iso(s.sent_at),
        isResend: s.resend_of !== null,
        resendable: s.status === 'failed' && s.template === 'contribution_reminder' && !s.resent,
      })),
      notes: notes.rows.map((n) => ({
        id: n.id,
        body: n.body,
        followUp: n.follow_up,
        closes: n.closes,
        closed: n.closed,
        staff: n.staff_name,
        createdAt: iso(n.created_at),
      })),
    };
  }

  /** Bloque ou débloque un compte. Bloquer coupe les sessions : plus de défi signé accepté. */
  async setUserBlocked(staff: StaffMember, userId: string, blocked: boolean, reason: string) {
    if (blocked && reason.trim().length < 5) throw new BadRequestException('Indiquez le motif du blocage.');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const { rowCount } = await q.query(
        'UPDATE users SET is_blocked = $2, blocked_reason = $3 WHERE id = $1',
        [userId, blocked, blocked ? reason.trim() : null],
      );
      if (rowCount !== 1) throw new NotFoundException('Utilisateur introuvable.');
      await appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: blocked ? 'staff.user_blocked' : 'staff.user_unblocked',
        payload: { user_id: userId, reason: reason.trim() || null },
      });
      return { isBlocked: blocked };
    });
  }

  /** Téléphone perdu ou volé : l'appareil ne peut plus ouvrir de session. */
  async revokeDevice(staff: StaffMember, userId: string, deviceId: string) {
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const { rowCount } = await q.query(
        'UPDATE devices SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL',
        [deviceId, userId],
      );
      if (rowCount !== 1) throw new NotFoundException('Appareil introuvable ou déjà révoqué.');
      await appendAudit(q, {
        groupId: null,
        actor: { type: 'staff', id: staff.id },
        action: 'staff.device_revoked',
        payload: { user_id: userId, device_id: deviceId },
      });
      return { revoked: true };
    });
  }
}
