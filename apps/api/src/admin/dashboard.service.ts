import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { TODAY_DRC_SQL } from '../groups/membership.js';

/** Chiffres du tableau de bord : des comptes, aucune donnée personnelle. */
@Injectable()
export class DashboardService {
  constructor(private readonly db: Db) {}

  async dashboard() {
    const { rows } = await this.db.query<Record<string, number>>(
      `SELECT
         (SELECT count(*)::int FROM users) AS users_total,
         (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS users_new_7d,
         (SELECT count(*)::int FROM users WHERE is_blocked) AS users_blocked,
         (SELECT count(*)::int FROM groups WHERE status = 'draft') AS groups_draft,
         (SELECT count(*)::int FROM groups WHERE status = 'active') AS groups_active,
         (SELECT count(*)::int FROM groups WHERE status = 'suspended') AS groups_suspended,
         (SELECT count(*)::int FROM groups WHERE status = 'closed') AS groups_closed,
         (SELECT count(*)::int FROM contributions
            WHERE (declared_at AT TIME ZONE 'Africa/Lubumbashi')::date = ${TODAY_DRC_SQL}) AS contributions_declared_today,
         (SELECT count(*)::int FROM confirmations
            WHERE decision = 'confirm' AND (confirmed_at AT TIME ZONE 'Africa/Lubumbashi')::date = ${TODAY_DRC_SQL})
            AS contributions_confirmed_today,
         (SELECT count(*)::int FROM disputes WHERE status = 'open') AS disputes_open,
         (SELECT count(*)::int FROM pin_reset_requests WHERE status = 'pending' AND expires_at > now()) AS pin_resets_pending,
         (SELECT count(*)::int FROM notifications WHERE status = 'failed' AND created_at > now() - interval '7 days')
            AS notifications_failed_7d`,
    );
    // Retards : paiements attendus sur des tours échus depuis 30 jours, sans déclaration valable
    const late = await this.db.query<{ expected: number; missing: number }>(
      `SELECT count(*)::int AS expected,
              count(*) FILTER (WHERE NOT EXISTS (
                SELECT 1 FROM contributions k
                WHERE k.cycle_id = c.id AND k.payer_membership_id = m.id AND k.status <> 'rejected'))::int AS missing
       FROM cycles c
       JOIN groups g ON g.id = c.group_id AND g.status = 'active'
       JOIN memberships m ON m.group_id = c.group_id AND m.status = 'active' AND m.id <> c.beneficiary_membership_id
       WHERE c.due_date < ${TODAY_DRC_SQL} AND c.due_date >= ${TODAY_DRC_SQL} - 30`,
    );
    const { expected, missing } = late.rows[0];
    return {
      ...rows[0],
      late_payments_30d: missing,
      late_rate_30d: expected === 0 ? null : Math.round((missing / expected) * 1000) / 10,
    };
  }
}
