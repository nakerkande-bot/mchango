import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { appendAudit, Db } from '../infra/database.js';
import { termsState } from '../groups/terms.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';
import { AuditLogService } from './audit-log.service.js';

/** Fiche d'une tontine : recherche, détail, suspension. */
@Injectable()
export class TontinesService {
  constructor(
    private readonly db: Db,
    private readonly audit: AuditLogService,
  ) {}

  async searchGroups(q: string, status: string, category = '', page = 1) {
    const { rows } = await this.db.query<{
      id: string;
      name: string;
      category: string;
      status: string;
      currency: string;
      amount: string;
      frequency: string;
      created_at: Date;
      members: number;
      president: string | null;
      open_disputes: number;
    }>(
      `SELECT g.id, g.name, g.category, g.status, g.currency, g.contribution_amount_minor AS amount, g.frequency, g.created_at,
              (SELECT count(*)::int FROM memberships m WHERE m.group_id = g.id AND m.status = 'active') AS members,
              (SELECT u.full_name FROM memberships m JOIN users u ON u.id = m.user_id
               WHERE m.group_id = g.id AND m.role = 'president' LIMIT 1) AS president,
              (SELECT count(*)::int FROM disputes d
               LEFT JOIN contributions k ON k.id = d.contribution_id LEFT JOIN remittances r ON r.id = d.remittance_id
               WHERE coalesce(k.group_id, r.group_id) = g.id AND d.status = 'open') AS open_disputes
       FROM groups g
       WHERE ($1 = '' OR g.name ILIKE '%' || $1 || '%') AND ($2 = '' OR g.status::text = $2)
         AND ($3 = '' OR g.category::text = $3)
       ORDER BY g.created_at DESC, g.id LIMIT 50 OFFSET $4`,
      [q.trim(), status, category, (page - 1) * 50],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      status: r.status,
      currency: r.currency,
      contributionAmountMinor: Number(r.amount),
      frequency: r.frequency,
      createdAt: iso(r.created_at),
      members: r.members,
      president: r.president,
      openDisputes: r.open_disputes,
    }));
  }

  async group(staff: StaffMember, groupId: string) {
    const g = await this.db.query<{
      id: string;
      name: string;
      category: string;
      status: string;
      currency: string;
      amount: string;
      frequency: string;
      start_date: string;
      turn_order_mode: string | null;
      draw_seed: string | null;
      suspended_reason: string | null;
      created_at: Date;
      has_payments: boolean;
    }>(
      `SELECT id, name, category, status, currency, contribution_amount_minor AS amount, frequency, start_date::text AS start_date,
              turn_order_mode, draw_seed, suspended_reason, created_at,
              EXISTS (SELECT 1 FROM contributions k WHERE k.group_id = groups.id AND k.status <> 'rejected')
                OR EXISTS (SELECT 1 FROM remittances r WHERE r.group_id = groups.id) AS has_payments
       FROM groups WHERE id = $1`,
      [groupId],
    );
    if (!g.rows[0]) throw new NotFoundException('Groupe introuvable.');
    const chainId = `group:${groupId}`;
    const [members, cycles, broken, events] = await Promise.all([
      this.db.query<{ user_id: string; full_name: string; phone: string; role: string; status: string; turn_order: number | null }>(
        `SELECT u.id AS user_id, u.full_name, u.phone, m.role, m.status, m.turn_order
         FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.group_id = $1
         ORDER BY m.turn_order NULLS LAST, m.joined_at`,
        [groupId],
      ),
      this.db.query<{ cycle_number: number; due_date: string; status: string; beneficiary: string; confirmed: number; expected: number }>(
        `SELECT c.cycle_number, c.due_date::text AS due_date, c.status, u.full_name AS beneficiary,
                (SELECT count(*)::int FROM contributions k WHERE k.cycle_id = c.id AND k.status = 'confirmed') AS confirmed,
                expected_payers(c) AS expected
         FROM cycles c JOIN memberships m ON m.id = c.beneficiary_membership_id JOIN users u ON u.id = m.user_id
         WHERE c.group_id = $1 ORDER BY c.cycle_number`,
        [groupId],
      ),
      this.db.query<{ broken: string | null }>('SELECT audit_verify_chain($1) AS broken', [chainId]),
      this.audit.recentEvents(chainId, 50),
    ]);
    // Travailleurs : les cotisations sont dans des chaînes privées, vérifiées une à une
    const slots = await this.db.query<{ chain_id: string; broken: string | null }>(
      `SELECT chain_id, audit_verify_chain(chain_id) AS broken
       FROM (SELECT DISTINCT chain_id FROM audit_log WHERE group_id = $1 AND chain_id LIKE 'group:%:slot:%') s
       ORDER BY chain_id`,
      [groupId],
    );
    const brokenSlots = slots.rows.filter((s) => s.broken !== null).map((s) => ({ chainId: s.chain_id, firstInvalidSeq: s.broken }));
    const r = g.rows[0];
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      status: r.status,
      currency: r.currency,
      contributionAmountMinor: Number(r.amount),
      frequency: r.frequency,
      startDate: r.start_date,
      turnOrderMode: r.turn_order_mode,
      drawSeed: r.draw_seed,
      suspendedReason: r.suspended_reason,
      // Dès le premier paiement déclaré, un participant ne peut plus être retiré
      hasPayments: r.has_payments,
      createdAt: iso(r.created_at),
      members: members.rows.map((m) => ({
        userId: m.user_id,
        fullName: m.full_name,
        phone: visiblePhone(staff, m.phone),
        role: m.role,
        status: m.status,
        turnOrder: m.turn_order,
      })),
      cycles: cycles.rows.map((c) => ({
        cycleNumber: c.cycle_number,
        dueDate: c.due_date,
        status: c.status,
        beneficiary: c.beneficiary,
        confirmed: c.confirmed,
        expected: c.expected,
      })),
      chain: {
        chainId,
        intact: broken.rows[0].broken === null && brokenSlots.length === 0,
        firstInvalidSeq: broken.rows[0].broken,
        privateChains: slots.rowCount,
        brokenPrivateChains: brokenSlots,
      },
      events,
      // Signatures du règlement, tant que la tontine est en préparation
      terms: r.status === 'draft' ? await termsState(this.db, groupId) : null,
    };
  }

  /**
   * Suspendre : plus de déclaration ni de rappel tant que la suspension dure (fraude, conflit grave).
   * Inscrit dans le journal du groupe, avec le motif.
   */
  async setGroupSuspended(staff: StaffMember, groupId: string, suspend: boolean, reason: string) {
    if (suspend && reason.trim().length < 5) throw new BadRequestException('Indiquez le motif de la suspension.');
    return this.db.transaction({ type: 'staff', id: staff.id }, async (q) => {
      const { rows } = await q.query<{ status: string; before: string | null }>(
        'SELECT status, status_before_suspension AS before FROM groups WHERE id = $1 FOR UPDATE',
        [groupId],
      );
      const g = rows[0];
      if (!g) throw new NotFoundException('Groupe introuvable.');
      if (suspend) {
        if (g.status !== 'active' && g.status !== 'draft') {
          throw new ConflictException('Seule une tontine en préparation ou en cours peut être suspendue.');
        }
        await q.query(
          `UPDATE groups SET status = 'suspended', status_before_suspension = status, suspended_reason = $2 WHERE id = $1`,
          [groupId, reason.trim()],
        );
      } else {
        if (g.status !== 'suspended') throw new ConflictException("Cette tontine n'est pas suspendue.");
        await q.query(
          `UPDATE groups SET status = coalesce(status_before_suspension, 'active'), status_before_suspension = NULL,
                  suspended_reason = NULL WHERE id = $1`,
          [groupId],
        );
      }
      await appendAudit(q, {
        groupId,
        actor: { type: 'staff', id: staff.id },
        action: suspend ? 'staff.group_suspended' : 'staff.group_reactivated',
        payload: { group_id: groupId, reason: reason.trim() || null },
      });
      const after = await q.query<{ status: string }>('SELECT status FROM groups WHERE id = $1', [groupId]);
      return { status: after.rows[0].status };
    });
  }
}
