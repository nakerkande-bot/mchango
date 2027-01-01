import type { Queryable } from '../infra/database.js';

/**
 * Tous les membres ont payé (et, si le président collecte, le bénéficiaire a confirmé la remise) :
 * le tour est clos, le suivant s'ouvre ; après le dernier, le groupe est terminé.
 */
export async function closeCycleIfComplete(q: Queryable, cycleId: string): Promise<'open' | 'completed'> {
  const { rows } = await q.query<{ group_id: string; done: boolean }>(
    `SELECT c.group_id,
            (SELECT count(*) FROM contributions k WHERE k.cycle_id = c.id AND k.status = 'confirmed') >= expected_payers(c)
            AND (NOT needs_remittance(c)
                 OR EXISTS (SELECT 1 FROM remittances r WHERE r.cycle_id = c.id AND r.status = 'confirmed')) AS done
     FROM cycles c WHERE c.id = $1 FOR UPDATE`,
    [cycleId],
  );
  const cycle = rows[0];
  if (!cycle.done) return 'open';
  await q.query(`UPDATE cycles SET status = 'completed' WHERE id = $1`, [cycleId]);
  const next = await q.query(
    `UPDATE cycles SET status = 'open'
     WHERE group_id = $1 AND status = 'upcoming' AND cycle_number =
           -- Le premier tour à venir : ceux annulés (participant retiré) ou déjà terminés sont sautés
           (SELECT min(cycle_number) FROM cycles WHERE group_id = $1 AND status = 'upcoming')
       -- Un seul tour en cours à la fois
       AND NOT EXISTS (SELECT 1 FROM cycles WHERE group_id = $1 AND status = 'open')`,
    [cycle.group_id],
  );
  if (next.rowCount === 0) {
    const remaining = await q.query(
      `SELECT 1 FROM cycles WHERE group_id = $1 AND status NOT IN ('completed', 'cancelled')`,
      [cycle.group_id],
    );
    if (remaining.rowCount === 0) {
      await q.query(`UPDATE groups SET status = 'closed' WHERE id = $1`, [cycle.group_id]);
    }
  }
  return 'completed';
}
