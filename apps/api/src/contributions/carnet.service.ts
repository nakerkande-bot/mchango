import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { photoUrlSql } from '../common/photo-url.js';
import { TODAY_DRC_SQL } from '../groups/membership.js';

/**
 * Objectif d'épargne et sa progression : la mise reçue (paiements confirmés à mon tour) par rapport
 * au montant visé, ou, s'il n'est pas fixé, à la mise complète attendue.
 */
function goalProgress(g: {
  goal_kind: string | null;
  goal_label: string | null;
  goal_target: string | null;
  goal_date: string | null;
  goal_shared: boolean | null;
  amount: string;
  expected: number;
  received: string;
}) {
  const pot = Number(g.amount) * g.expected;
  const target = g.goal_target === null ? pot : Number(g.goal_target);
  const received = Number(g.received);
  return {
    kind: g.goal_kind,
    label: g.goal_label,
    targetAmountMinor: g.goal_target === null ? null : Number(g.goal_target),
    targetDate: g.goal_date,
    sharedWithGroup: Boolean(g.goal_shared),
    effectiveTargetMinor: target,
    progressMinor: received,
    progressPercent: target <= 0 ? 0 : Math.min(100, Math.floor((100 * received) / target)),
    reached: received >= target,
  };
}

/** Carnet personnel d'un membre. */
@Injectable()
export class CarnetService {
  constructor(private readonly db: Db) {}

  /**
   * Carnet personnel, toutes tontines confondues : ce que j'ai versé et reçu (paiements confirmés),
   * mes prochains paiements et mon tour. Des montants constatés, pas un solde : Mchango ne détient rien.
   * Le président qui collecte n'a pas « reçu » l'argent des autres : seule compte la remise, où sa propre part est versée.
   */
  async carnet(userId: string) {
    const groups = await this.db.query<{
      group_id: string;
      name: string;
      status: string;
      currency: string;
      amount: string;
      frequency: string;
      membership_id: string;
      my_cycle: number | null;
      my_due: string | null;
      my_cycle_status: string | null;
      expected: number;
      paid_count: number;
      paid: string;
      received: string;
      received_count: number;
      pending: number;
      goal_kind: string | null;
      goal_label: string | null;
      goal_target: string | null;
      goal_date: string | null;
      goal_shared: boolean | null;
      open_cycle: number | null;
      open_confirmed: number;
      open_expected: number | null;
    }>(
      `SELECT g.id AS group_id, g.name, g.status, g.currency, g.contribution_amount_minor AS amount, g.frequency,
              m.id AS membership_id,
              mc.cycle_number AS my_cycle, mc.due_date::text AS my_due, mc.status AS my_cycle_status,
              (SELECT count(*)::int - 1 FROM memberships x WHERE x.group_id = g.id AND x.status = 'active') AS expected,
              expected_payers(oc) AS open_expected,
              (SELECT count(*)::int FROM contributions k WHERE k.payer_membership_id = m.id AND k.status = 'confirmed')
                + given.n AS paid_count,
              (SELECT coalesce(sum(k.amount_minor), 0) FROM contributions k
                WHERE k.payer_membership_id = m.id AND k.status = 'confirmed')
                + given.n * g.contribution_amount_minor AS paid,
              (SELECT coalesce(sum(k.amount_minor), 0) FROM contributions k
                WHERE k.receiver_membership_id = m.id AND k.cycle_id = mc.id AND k.status = 'confirmed') + got.amount AS received,
              (SELECT count(*)::int FROM contributions k
                WHERE k.receiver_membership_id = m.id AND k.cycle_id = mc.id AND k.status = 'confirmed') + got.n AS received_count,
              (SELECT count(*)::int FROM contributions k
                WHERE k.payer_membership_id = m.id AND k.status IN ('declared', 'disputed')) AS pending,
              s.kind AS goal_kind, s.label AS goal_label, s.target_amount_minor AS goal_target,
              s.target_date::text AS goal_date, s.shared_with_group AS goal_shared,
              oc.cycle_number AS open_cycle,
              (SELECT count(*)::int FROM contributions k WHERE k.cycle_id = oc.id AND k.status = 'confirmed') AS open_confirmed
       FROM memberships m
       JOIN groups g ON g.id = m.group_id
       LEFT JOIN cycles mc ON mc.group_id = g.id AND mc.beneficiary_membership_id = m.id
       -- Tour en cours : les mêmes chiffres que le tableau des tours
       LEFT JOIN cycles oc ON oc.id = (SELECT c.id FROM cycles c
                                       WHERE c.group_id = g.id AND c.status = 'open'
                                       ORDER BY c.cycle_number LIMIT 1)
       -- Sommes remises (j'étais président) et reçues (c'était mon tour), une fois confirmées
       CROSS JOIN LATERAL (SELECT count(*)::int AS n FROM remittances r
                           WHERE r.payer_membership_id = m.id AND r.status = 'confirmed') given
       CROSS JOIN LATERAL (SELECT count(*)::int AS n, coalesce(sum(r.amount_minor), 0) AS amount FROM remittances r
                           WHERE r.receiver_membership_id = m.id AND r.status = 'confirmed') got
       LEFT JOIN savings_goals s ON s.membership_id = m.id AND s.archived_at IS NULL
       WHERE m.user_id = $1 AND m.status = 'active'
       ORDER BY g.created_at DESC`,
      [userId],
    );
    // Prochain paiement à faire dans chaque tontine en cours : le premier tour non payé dont je ne suis pas bénéficiaire
    const toPay = await this.db.query<{
      group_id: string;
      name: string;
      currency: string;
      amount: string;
      cycle_number: number;
      due_date: string;
      beneficiary: string;
      beneficiary_photo: string | null;
      late: boolean;
    }>(
      `SELECT DISTINCT ON (g.id) g.id AS group_id, g.name, g.currency, g.contribution_amount_minor AS amount,
              c.cycle_number, c.due_date::text AS due_date, bu.full_name AS beneficiary,
              ${photoUrlSql('bu.id')} AS beneficiary_photo,
              c.due_date < ${TODAY_DRC_SQL} AS late
       FROM memberships m
       JOIN groups g ON g.id = m.group_id AND g.status = 'active'
       JOIN cycles c ON c.group_id = g.id AND c.status IN ('open', 'upcoming') AND owes_contribution(m, c)
       -- Celui que je paie : le bénéficiaire du tour, ou le président s'il collecte
       JOIN memberships bm ON bm.id = turn_receiver(c) JOIN users bu ON bu.id = bm.user_id
       WHERE m.user_id = $1 AND m.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM contributions k
                         WHERE k.cycle_id = c.id AND k.payer_membership_id = m.id AND k.status <> 'rejected')
       ORDER BY g.id, c.cycle_number`,
      [userId],
    );

    const totals = new Map<string, { currency: string; paidMinor: number; receivedMinor: number }>();
    for (const g of groups.rows) {
      const t = totals.get(g.currency) ?? { currency: g.currency, paidMinor: 0, receivedMinor: 0 };
      t.paidMinor += Number(g.paid);
      t.receivedMinor += Number(g.received);
      totals.set(g.currency, t);
    }
    const upcoming = [
      ...toPay.rows.map((p) => ({
        kind: 'pay' as const,
        groupId: p.group_id,
        groupName: p.name,
        cycleNumber: p.cycle_number,
        dueDate: p.due_date,
        amountMinor: Number(p.amount),
        currency: p.currency,
        counterpart: p.beneficiary,
        counterpartPhoto: p.beneficiary_photo,
        late: p.late,
      })),
      ...groups.rows
        .filter((g) => g.status === 'active' && g.my_cycle !== null && g.my_cycle_status !== 'completed' && g.my_cycle_status !== 'cancelled')
        .map((g) => ({
          kind: 'receive' as const,
          groupId: g.group_id,
          groupName: g.name,
          cycleNumber: g.my_cycle!,
          dueDate: g.my_due!,
          amountMinor: Number(g.amount) * g.expected,
          currency: g.currency,
          counterpart: null,
          counterpartPhoto: null,
          late: false,
        })),
    ].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.kind === 'pay' ? -1 : 1));

    return {
      totals: [...totals.values()],
      upcoming,
      groups: groups.rows.map((g) => ({
        groupId: g.group_id,
        name: g.name,
        status: g.status,
        currency: g.currency,
        contributionAmountMinor: Number(g.amount),
        frequency: g.frequency,
        myTurn: g.my_cycle === null ? null : { cycleNumber: g.my_cycle, dueDate: g.my_due, status: g.my_cycle_status },
        openTurn:
          g.open_cycle === null
            ? null
            : { cycleNumber: g.open_cycle, confirmedCount: g.open_confirmed, expectedCount: g.open_expected ?? g.expected },
        paidCount: g.paid_count,
        paidMinor: Number(g.paid),
        receivedCount: g.received_count,
        receivedMinor: Number(g.received),
        pendingCount: g.pending,
        goal: g.goal_label === null ? null : goalProgress(g),
      })),
    };
  }
}
