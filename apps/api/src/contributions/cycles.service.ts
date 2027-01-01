import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { requireMember, TODAY_DRC_SQL } from '../groups/membership.js';
import { toContribution, type ContributionRow } from './contribution.js';
import { findCycle } from './cycle-lookup.js';
import { PresidentFeesService } from './president-fees.service.js';
import { RemittancesService } from './remittances.service.js';
import type { RiskLevel } from './risk.js';

/** Lecture des tours : le tableau d'une tontine et le détail d'un tour. */
@Injectable()
export class CyclesService {
  constructor(
    private readonly db: Db,
    private readonly presidentFees: PresidentFeesService,
    private readonly remittances: RemittancesService,
  ) {}

  /** Tableau des tours : bénéficiaire, échéance, avancement des confirmations. */
  async board(userId: string, groupId: string) {
    const me = await requireMember(this.db, userId, groupId);
    const { rows } = await this.db.query<{
      cycle_number: number;
      due_date: string;
      status: string;
      beneficiary_membership_id: string;
      beneficiary_name: string;
      confirmed: number;
      declared: number;
      expected: number;
      goal_kind: string | null;
      goal_label: string | null;
    }>(
      `SELECT c.cycle_number, c.due_date::text AS due_date, c.status, c.beneficiary_membership_id,
              u.full_name AS beneficiary_name,
              -- Objectif du bénéficiaire, s'il a choisi de le montrer au groupe
              s.kind AS goal_kind, s.label AS goal_label,
              (SELECT count(*)::int FROM contributions k
               WHERE k.cycle_id = c.id AND k.status = 'confirmed') AS confirmed,
              -- Paiements déclarés, confirmés ou non : dès le premier, le tour ne s'échange plus
              (SELECT count(*)::int FROM contributions k
               WHERE k.cycle_id = c.id AND k.status <> 'rejected') AS declared,
              expected_payers(c) AS expected
       FROM cycles c
       JOIN memberships m ON m.id = c.beneficiary_membership_id
       JOIN users u ON u.id = m.user_id
       LEFT JOIN savings_goals s ON s.membership_id = m.id AND s.shared_with_group AND s.archived_at IS NULL
       WHERE c.group_id = $1
       ORDER BY c.cycle_number`,
      [groupId],
    );
    return {
      myMembershipId: me.id,
      cycles: rows.map((r) => ({
        cycleNumber: r.cycle_number,
        dueDate: r.due_date,
        status: r.status,
        beneficiary: {
          membershipId: r.beneficiary_membership_id,
          fullName: r.beneficiary_name,
          goal: r.goal_label ? { kind: r.goal_kind, label: r.goal_label } : null,
        },
        confirmedCount: r.confirmed,
        declaredCount: r.declared,
        expectedCount: r.expected,
      })),
    };
  }

  /** Détail d'un tour : pour chaque membre qui doit payer, où en est sa cotisation. */
  async cycle(userId: string, groupId: string, cycleNumber: number) {
    const me = await requireMember(this.db, userId, groupId);
    const cycle = await findCycle(this.db, groupId, cycleNumber);
    const category = await this.db.query<{ category: string }>('SELECT category FROM groups WHERE id = $1', [groupId]);
    // Travailleurs : les collègues ne voient pas qui a payé ou qui est en retard. Seuls le payeur,
    // le bénéficiaire du tour, le président (et le témoin d'une remise en espèces) voient une ligne.
    const privateStatuses =
      category.rows[0].category === 'workers' && me.role !== 'president' && me.id !== cycle.beneficiary_membership_id;
    const { rows } = await this.db.query<
      Partial<ContributionRow> & {
        membership_id: string;
        full_name: string;
        turn_order: number | null;
        overdue: boolean;
        decisions: { decision: string; membershipId: string; at: string }[] | null;
        needs_president: boolean | null;
        risk_level: RiskLevel | null;
        risk_reasons: { code: string; points: number }[] | null;
      }
    >(
      `SELECT m.id AS membership_id, u.full_name, m.turn_order,
              ($2::date < ${TODAY_DRC_SQL}) AS overdue,
              k.id, k.witness_membership_id, k.collection_account_id, k.amount_minor, k.method, k.tx_reference, k.status,
              k.is_late, k.offline_id, k.declared_at, k.payer_membership_id, k.receiver_membership_id,
              (SELECT json_agg(json_build_object('decision', f.decision,
                                                 'membershipId', f.confirmed_by,
                                                 'at', f.confirmed_at) ORDER BY f.confirmed_at)
               FROM confirmations f WHERE f.contribution_id = k.id) AS decisions,
              (SELECT contribution_needs_president(y) FROM contributions y WHERE y.id = k.id) AS needs_president,
              r.level AS risk_level, r.reasons AS risk_reasons
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       JOIN cycles t ON t.id = $3
       LEFT JOIN LATERAL (
         SELECT * FROM contributions x
         WHERE x.cycle_id = $3 AND x.payer_membership_id = m.id AND x.status <> 'rejected'
         ORDER BY x.declared_at DESC LIMIT 1
       ) k ON true
       LEFT JOIN contribution_risk r ON r.contribution_id = k.id
       WHERE m.group_id = $1 AND m.status = 'active' AND owes_contribution(m, t)
       ORDER BY m.turn_order NULLS LAST, u.full_name`,
      [groupId, cycle.due_date, cycle.id],
    );
    return {
      myMembershipId: me.id,
      cycleNumber,
      dueDate: cycle.due_date,
      status: cycle.status,
      beneficiaryMembershipId: cycle.beneficiary_membership_id,
      // À qui les membres paient : le bénéficiaire, ou le président s'il collecte
      receiverMembershipId: cycle.receiver_membership_id,
      // Remise du président au bénéficiaire (null : paiement direct, ou tour du président)
      remittance: await this.remittances.forCycle(this.db, cycle.id),
      // Part du président pour ce tour (null : 0 %, ou tour du président)
      presidentFee: cycle.status === 'cancelled' ? null : await this.presidentFees.forCycle(this.db, groupId, cycle.id, cycle.beneficiary_membership_id),
      privateStatuses,
      // Tour annulé (participant retiré) : personne n'a à payer
      payers: (cycle.status === 'cancelled' ? [] : rows).map((r) =>
        privateStatuses && r.membership_id !== me.id && r.witness_membership_id !== me.id
          ? { membershipId: r.membership_id, fullName: r.full_name, status: 'private', contribution: null, decisions: [] }
          : {
              membershipId: r.membership_id,
              fullName: r.full_name,
              // Pas de déclaration : « attendue », ou « en retard » après l'échéance
              status: r.status ?? (r.overdue ? 'late' : 'expected'),
              contribution: r.id
                ? {
                    ...toContribution(r as ContributionRow),
                    // Niveau de risque : pour le bénéficiaire et le témoin seulement. Le payeur ne doit pas
                    // apprendre quelles règles l'ont signalé.
                    risk:
                      r.risk_level && (me.id === r.receiver_membership_id || me.id === r.witness_membership_id)
                        ? { level: r.risk_level, reasons: (r.risk_reasons ?? []).map((x) => x.code) }
                        : null,
                  }
                : null,
              decisions: r.decisions ?? [],
              // Le bénéficiaire a dit « J'ai reçu » : il ne manque plus que le président
              awaitingPresident:
                (r.status === 'declared' || r.status === 'disputed') &&
                r.needs_president === true &&
                (r.decisions ?? []).some((d) => d.decision === 'confirm') &&
                !(r.decisions ?? []).some((d) => d.decision === 'validate'),
            },
      ),
    };
  }
}
