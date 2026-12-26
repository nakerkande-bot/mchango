import { Injectable } from '@nestjs/common';
import { requireMember, TODAY_DRC_SQL } from '../groups/membership.js';
import { Db, type Queryable } from '../infra/database.js';
import { scoreOf, type PaymentCounts, type Score } from './score.js';

const NONE: PaymentCounts = { onTime: 0, late: 0, missed: 0, rejected: 0 };

/** Scores calculés à la lecture, jamais stockés (spec/scores.md). */
@Injectable()
export class ScoresService {
  constructor(private readonly db: Db) {}

  async forGroup(userId: string, groupId: string) {
    const me = await requireMember(this.db, userId, groupId);
    const { category, root } = (
      await this.db.query<{ category: string; root: string }>(
        'SELECT category, tontine_root(id) AS root FROM groups WHERE id = $1',
        [groupId],
      )
    ).rows[0];
    const members = (
      await this.db.query<{ id: string; user_id: string }>(
        `SELECT id, user_id FROM memberships WHERE group_id = $1 AND status = 'active' ORDER BY turn_order NULLS LAST, id`,
        [groupId],
      )
    ).rows;
    const people = await countPayments(this.db, 'users', members.map((m) => m.user_id));
    // Travailleurs : comme l'état des paiements, le score des collègues n'est vu que du président
    const privateScores = category === 'workers' && me.role !== 'president';
    return {
      tontine: (await this.ofTontines([root])).get(root)!,
      privateScores,
      members: members
        .filter((m) => !privateScores || m.id === me.id)
        .map((m) => ({ membershipId: m.id, ...scoreOf(people.get(m.user_id) ?? NONE) })),
      mine: people.get(userId) ?? NONE,
    };
  }

  /** Score de tontines, désignées par leur racine (la première d'une série de relances). */
  ofTontines(roots: string[], q: Queryable = this.db): Promise<Map<string, Score>> {
    return this.scores(q, 'tontines', roots);
  }

  ofUsers(userIds: string[]): Promise<Map<string, Score>> {
    return this.scores(this.db, 'users', userIds);
  }

  private async scores(q: Queryable, by: 'tontines' | 'users', ids: string[]) {
    const counts = await countPayments(q, by, ids);
    return new Map(ids.map((id) => [id, scoreOf(counts.get(id) ?? NONE)]));
  }
}

/** Cotisations dues sur 24 mois, par personne (toutes ses tontines) ou par tontine (relances comprises). */
async function countPayments(q: Queryable, by: 'tontines' | 'users', ids: string[]): Promise<Map<string, PaymentCounts>> {
  const scope =
    by === 'users'
      ? 'SELECT user_id AS key, id, group_id FROM memberships WHERE user_id = ANY($1::uuid[])'
      : `SELECT l.root AS key, m.id, m.group_id FROM memberships m JOIN (
           WITH RECURSIVE line AS (
             SELECT id AS root, id FROM groups WHERE id = ANY($1::uuid[])
             UNION ALL SELECT line.root, g.id FROM groups g JOIN line ON g.previous_group_id = line.id)
           SELECT * FROM line) l ON l.id = m.group_id`;
  const { rows } = await q.query<{ key: string } & PaymentCounts>(
    `SELECT s.key,
            count(*) FILTER (WHERE k.status = 'confirmed' AND NOT k.is_late)::int AS "onTime",
            count(*) FILTER (WHERE k.status = 'confirmed' AND k.is_late)::int AS late,
            count(*) FILTER (WHERE k.id IS NULL AND c.due_date < ${TODAY_DRC_SQL})::int AS missed,
            coalesce(sum((SELECT count(*) FROM contributions r
                          WHERE r.cycle_id = c.id AND r.payer_membership_id = m.id AND r.status = 'rejected')), 0)::int AS rejected
     FROM (${scope}) s
     JOIN memberships m ON m.id = s.id AND m.status = 'active'
     JOIN cycles c ON c.group_id = m.group_id AND c.beneficiary_membership_id <> m.id AND c.status <> 'cancelled'
     -- Au plus une déclaration non rejetée par payeur et par tour (uq_contrib_active_per_payer)
     LEFT JOIN contributions k ON k.cycle_id = c.id AND k.payer_membership_id = m.id AND k.status <> 'rejected'
     WHERE c.due_date >= ${TODAY_DRC_SQL} - interval '24 months'
     GROUP BY s.key`,
    [ids],
  );
  return new Map(rows.map(({ key, ...counts }) => [key, counts]));
}
