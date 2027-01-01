import { NotFoundException } from '@nestjs/common';
import type { Queryable } from '../infra/database.js';

/** Un tour de la tontine, ou 404. */
export async function findCycle(q: Queryable, groupId: string, cycleNumber: number) {
  const { rows } = await q.query<{
    id: string;
    due_date: string;
    status: string;
    beneficiary_membership_id: string;
    /** À qui les membres paient : le président s'il collecte, sinon le bénéficiaire du tour. */
    receiver_membership_id: string;
  }>(
    `SELECT id, due_date::text AS due_date, status, beneficiary_membership_id,
            turn_receiver(c) AS receiver_membership_id
     FROM cycles c WHERE group_id = $1 AND cycle_number = $2`,
    [groupId, cycleNumber],
  );
  if (!rows[0]) throw new NotFoundException('Tour introuvable.');
  return rows[0];
}
