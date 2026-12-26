import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { requireMember } from '../groups/membership.js';
import { appendAudit, type Actor, type Queryable } from '../infra/database.js';
import type { Score } from '../scores/score.js';

export type UserActor = Actor & { id: string };

/** Score à partir duquel une tontine est crédible (spec/reseau.md). */
export const CREDIBLE_SCORE = 75;
export const isCredible = (s: Score | undefined) => (s?.score ?? 0) >= CREDIBLE_SCORE;

/** Un côté d'une connexion : la racine de la tontine, et sa version courante après relances. */
export interface Side {
  root: string;
  current: string;
  name: string;
  status: string;
  freeSeats: number;
  memberCount: number;
  presidentId: string | null;
  presidentName: string | null;
  presidentPhone: string | null;
}

export interface Link {
  id: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'ended';
  requester: Side;
  target: Side;
}

const sideSql = (root: string) => `(
  SELECT json_build_object('root', ${root}, 'current', g.id, 'name', g.name, 'status', g.status,
           'memberCount', n.members, 'freeSeats', CASE WHEN g.status = 'draft' THEN g.max_members - n.members ELSE 0 END,
           'presidentId', u.id, 'presidentName', u.full_name, 'presidentPhone', u.phone)
  FROM groups g
  CROSS JOIN LATERAL (SELECT count(*)::int AS members FROM memberships WHERE group_id = g.id AND status = 'active') n
  LEFT JOIN memberships p ON p.group_id = g.id AND p.role = 'president' AND p.status = 'active'
  LEFT JOIN users u ON u.id = p.user_id
  WHERE g.id = tontine_current(${root}))`;

const LINK_SQL = `SELECT l.id, l.status, ${sideSql('l.group_id')} AS requester, ${sideSql('l.target_group_id')} AS target
  FROM tontine_links l`;

/** Demandes en attente et connexions d'une tontine, désignée par sa racine. */
export async function linksOf(q: Queryable, root: string): Promise<Link[]> {
  const { rows } = await q.query<Link>(
    `${LINK_SQL} WHERE $1 IN (l.group_id, l.target_group_id) AND l.status IN ('pending', 'accepted') ORDER BY l.created_at`,
    [root],
  );
  return rows;
}

export async function sideOf(q: Queryable, root: string): Promise<Side> {
  return (await q.query<{ side: Side }>(`SELECT ${sideSql('$1::uuid')} AS side`, [root])).rows[0].side;
}

/** La connexion vue par l'un des deux présidents, verrouillée ; 404 pour toute autre personne. */
export async function lockLink(q: Queryable, userId: string, linkId: string): Promise<{ link: Link; mine: Side; other: Side }> {
  const { rows } = await q.query<Link>(`${LINK_SQL} WHERE l.id = $1 FOR UPDATE OF l`, [linkId]);
  const link = rows[0];
  if (link?.requester.presidentId === userId) return { link, mine: link.requester, other: link.target };
  if (link?.target.presidentId === userId) return { link, mine: link.target, other: link.requester };
  throw new NotFoundException('Connexion introuvable.');
}

/** Racine de la tontine, si l'utilisateur la préside ; 404 pour un non-membre. */
export async function presidedRoot(q: Queryable, userId: string, groupId: string): Promise<string> {
  const me = await requireMember(q, userId, groupId);
  if (me.role !== 'president') throw new ForbiddenException('Seul le président gère les connexions de la tontine.');
  return (await q.query<{ root: string }>('SELECT tontine_root($1) AS root', [groupId])).rows[0].root;
}

/** Les deux tontines doivent être crédibles maintenant, pas seulement au moment de la connexion. */
export function requireCredible(scores: Map<string, Score>, mine: string, other?: string) {
  if (!isCredible(scores.get(mine))) {
    throw new ConflictException(`Il faut un score de ${CREDIBLE_SCORE} ou plus pour se connecter à d'autres tontines.`);
  }
  if (other && !isCredible(scores.get(other))) {
    throw new ConflictException("Le score de l'autre tontine n'est plus suffisant.");
  }
}

/** Écrit dans le journal de chaque tontine concernée, toujours dans le même ordre (pas d'interblocage). */
export async function auditSides(q: Queryable, actor: Actor, action: string, linkId: string, sides: [Side, Side]) {
  const [a, b] = sides;
  const entries = [
    { groupId: a.current, tontine: b.name },
    { groupId: b.current, tontine: a.name },
  ].sort((x, y) => x.groupId.localeCompare(y.groupId));
  for (const { groupId, tontine } of entries) {
    await appendAudit(q, { groupId, actor, action, payload: { link_id: linkId, tontine } });
  }
}
