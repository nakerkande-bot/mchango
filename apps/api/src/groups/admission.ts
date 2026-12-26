import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Queryable } from '../infra/database.js';
import { requirePhoto } from '../profile/photos.service.js';

/** Fait entrer une personne qui accepte le règlement, par code d'invitation ou sur recommandation. */
export async function admitMember(q: Queryable, groupId: string, userId: string): Promise<void> {
  await requirePhoto(q, userId);
  // Verrou sur le groupe : deux arrivées simultanées ne dépassent pas la taille maximale
  const group = await q.query<{ status: string; max_members: number }>(
    'SELECT status, max_members FROM groups WHERE id = $1 FOR UPDATE',
    [groupId],
  );
  if (group.rows[0].status !== 'draft') {
    throw new ConflictException('Le groupe a déjà démarré : on ne peut plus le rejoindre.');
  }
  const existing = await q.query<{ status: string }>(
    'SELECT status FROM memberships WHERE group_id = $1 AND user_id = $2',
    [groupId, userId],
  );
  if (existing.rows[0]?.status === 'active') {
    throw new ConflictException('Vous êtes déjà membre de ce groupe.');
  }
  if (existing.rows[0]) {
    throw new ForbiddenException(
      'Vous avez quitté ou été retiré de ce groupe. Demandez au président de vous réintégrer.',
    );
  }
  const count = await q.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM memberships WHERE group_id = $1 AND status = 'active'`,
    [groupId],
  );
  if (count.rows[0].n >= group.rows[0].max_members) {
    throw new ConflictException('Le groupe est complet.');
  }

  await q.query(
    `INSERT INTO memberships (group_id, user_id, role, status, rules_accepted_at)
     VALUES ($1, $2, 'member', 'active', now())`,
    [groupId, userId],
  );
}
