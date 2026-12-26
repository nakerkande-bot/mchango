import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import type { StaffMember } from './staff-auth.service.js';
import { visiblePhone } from './phone-visibility.js';
import { iso } from '../common/iso.js';

/** Seuils des alertes de fraude (spec/backoffice.md) : signaux à vérifier, pas des preuves. */
export const ALERT_RULES = {
  pinResets: { count: 2, days: 30 },
  newDevices: { count: 3, days: 7 },
  rejected: { count: 2, days: 30 },
};

/** Signaux de fraude à vérifier par une personne : jamais une décision automatique. */
@Injectable()
export class FraudAlertsService {
  constructor(private readonly db: Db) {}

  /**
   * Signaux simples à vérifier par l'équipe (aucune action automatique, aucun gel) :
   * plusieurs « PIN oublié », beaucoup de nouveaux téléphones, déclarations rejetées à répétition,
   * ID de transaction déjà utilisé dans une autre déclaration.
   */
  async alerts(staff: StaffMember) {
    const r = ALERT_RULES;
    const [pinResets, devices, rejected, reused, risky] = await Promise.all([
      this.db.query<{ user_id: string; full_name: string; phone: string; n: number; last_at: Date }>(
        `SELECT u.id AS user_id, u.full_name, u.phone, count(*)::int AS n, max(p.created_at) AS last_at
         FROM pin_reset_requests p JOIN users u ON u.id = p.user_id
         WHERE p.created_at > now() - make_interval(days => $1)
         GROUP BY u.id HAVING count(*) >= $2 ORDER BY last_at DESC LIMIT 50`,
        [r.pinResets.days, r.pinResets.count],
      ),
      this.db.query<{ user_id: string; full_name: string; phone: string; n: number; last_at: Date }>(
        `SELECT u.id AS user_id, u.full_name, u.phone, count(*)::int AS n, max(d.created_at) AS last_at
         FROM devices d JOIN users u ON u.id = d.user_id
         WHERE d.created_at > now() - make_interval(days => $1)
         GROUP BY u.id HAVING count(*) >= $2 ORDER BY last_at DESC LIMIT 50`,
        [r.newDevices.days, r.newDevices.count],
      ),
      this.db.query<{ user_id: string; full_name: string; phone: string; n: number; last_at: Date }>(
        `SELECT u.id AS user_id, u.full_name, u.phone, count(*)::int AS n, max(k.declared_at) AS last_at
         FROM contributions k JOIN memberships m ON m.id = k.payer_membership_id JOIN users u ON u.id = m.user_id
         WHERE k.status = 'rejected' AND k.declared_at > now() - make_interval(days => $1)
         GROUP BY u.id HAVING count(*) >= $2 ORDER BY last_at DESC LIMIT 50`,
        [r.rejected.days, r.rejected.count],
      ),
      this.db.query<{ method: string; tx_reference: string; n: number; payers: string[]; groups: string[]; last_at: Date }>(
        `SELECT k.method, k.tx_reference, count(*)::int AS n,
                array_agg(DISTINCT u.full_name) AS payers, array_agg(DISTINCT g.name) AS groups,
                max(k.declared_at) AS last_at
         FROM contributions k
         JOIN memberships m ON m.id = k.payer_membership_id JOIN users u ON u.id = m.user_id
         JOIN groups g ON g.id = k.group_id
         WHERE k.tx_reference IS NOT NULL
         GROUP BY k.method, k.tx_reference HAVING count(*) >= 2 ORDER BY last_at DESC LIMIT 50`,
      ),
      // Déclarations orange ou rouges (score de risque) des 30 derniers jours, encore à surveiller
      this.db.query<{
        contribution_id: string; level: string; score: number; reasons: { code: string }[]; status: string;
        user_id: string; full_name: string; phone: string; group_id: string; group_name: string;
        cycle_number: number; method: string; tx_reference: string | null; declared_at: Date;
      }>(
        `SELECT r.contribution_id, r.level, r.score, r.reasons, k.status, u.id AS user_id, u.full_name, u.phone,
                g.id AS group_id, g.name AS group_name, c.cycle_number, k.method, k.tx_reference, k.declared_at
         FROM contribution_risk r JOIN contributions k ON k.id = r.contribution_id
         JOIN memberships m ON m.id = k.payer_membership_id JOIN users u ON u.id = m.user_id
         JOIN groups g ON g.id = k.group_id JOIN cycles c ON c.id = k.cycle_id
         WHERE r.level <> 'green' AND r.computed_at > now() - interval '30 days'
         ORDER BY (r.level = 'red') DESC, r.computed_at DESC LIMIT 100`,
      ),
    ]);
    const person = (x: { user_id: string; full_name: string; phone: string; n: number; last_at: Date }) => ({
      userId: x.user_id,
      fullName: x.full_name,
      phone: visiblePhone(staff, x.phone),
      count: x.n,
      lastAt: iso(x.last_at),
    });
    return {
      rules: r,
      pinResets: pinResets.rows.map(person),
      newDevices: devices.rows.map(person),
      rejected: rejected.rows.map(person),
      reusedTxReferences: reused.rows.map((x) => ({
        method: x.method,
        txReference: x.tx_reference,
        count: x.n,
        payers: x.payers,
        groups: x.groups,
        lastAt: iso(x.last_at),
      })),
      riskyContributions: risky.rows.map((x) => ({
        contributionId: x.contribution_id,
        level: x.level,
        score: x.score,
        reasons: x.reasons.map((reason) => reason.code),
        status: x.status,
        payer: { userId: x.user_id, fullName: x.full_name, phone: visiblePhone(staff, x.phone) },
        group: { id: x.group_id, name: x.group_name, cycleNumber: x.cycle_number },
        method: x.method,
        txReference: x.tx_reference,
        declaredAt: iso(x.declared_at),
      })),
    };
  }
}
