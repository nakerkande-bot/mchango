import { ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { requireMember } from '../groups/membership.js';
import { appendAudit, Db, isUniqueViolation, type Queryable } from '../infra/database.js';
import { ScoresService } from '../scores/scores.service.js';
import {
  auditSides, CREDIBLE_SCORE, isCredible, linksOf, lockLink, presidedRoot, requireCredible, sideOf, type Side, type UserActor,
} from './link.js';
import { OffersBetweenTontines } from './offers.service.js';
import { RecommendationsService } from './recommendations.service.js';

const MAX_PENDING = 10;
const RETRY_DAYS = 30;

export type LinkDecision = 'accept' | 'decline' | 'cancel' | 'end';

/** Tontines crédibles qui se trouvent et se connectent (spec/reseau.md). */
@Injectable()
export class NetworkService {
  constructor(
    private readonly db: Db,
    private readonly scores: ScoresService,
    private readonly offers: OffersBetweenTontines,
    private readonly recommendations: RecommendationsService,
  ) {}

  async view(userId: string, groupId: string) {
    const me = await requireMember(this.db, userId, groupId);
    const president = me.role === 'president';
    const { root, visible } = (
      await this.db.query<{ root: string; visible: boolean | null }>(
        `SELECT r.root, (SELECT visible FROM tontine_listings WHERE group_id = r.root) AS visible
         FROM (SELECT tontine_root($1) AS root) r`,
        [groupId],
      )
    ).rows[0];
    const links = (await linksOf(this.db, root)).map((l) => ({
      id: l.id,
      status: l.status,
      incoming: l.target.root === root,
      other: l.target.root === root ? l.requester : l.target,
    }));
    const scores = await this.scores.ofTontines([root, ...links.map((l) => l.other.root)]);
    const card = (l: (typeof links)[number]) => ({ linkId: l.id, ...this.publicCard(l.other), ...scores.get(l.other.root)! });
    const connected = links.filter((l) => l.status === 'accepted');
    const pending = links.filter((l) => l.status === 'pending');
    return {
      ...scores.get(root)!,
      credible: isCredible(scores.get(root)),
      minScore: CREDIBLE_SCORE,
      visible: visible ?? false,
      connected: connected.map((l) => ({
        ...card(l),
        // Les numéros : entre présidents connectés seulement
        president: president ? { fullName: l.other.presidentName, phone: l.other.presidentPhone } : null,
        freeSeats: president ? l.other.freeSeats : null,
      })),
      incoming: president ? pending.filter((l) => l.incoming).map(card) : [],
      outgoing: president ? pending.filter((l) => !l.incoming).map(card) : [],
      offers: president ? await this.offers.received(root) : [],
      recommendations: president ? await this.recommendations.received(root) : [],
      sentRecommendations: president ? await this.recommendations.sent(root) : [],
    };
  }

  async setVisible(actor: UserActor, groupId: string, visible: boolean) {
    return this.db.transaction(actor, async (q) => {
      const root = await presidedRoot(q, actor.id, groupId);
      // Se cacher reste toujours possible
      if (visible) requireCredible(await this.scores.ofTontines([root], q), root);
      const { rowCount } = await q.query(
        `INSERT INTO tontine_listings AS l (group_id, visible) VALUES ($1, $2)
         ON CONFLICT (group_id) DO UPDATE SET visible = $2, updated_at = now() WHERE l.visible <> $2`,
        [root, visible],
      );
      if (rowCount) await appendAudit(q, { groupId, actor, action: 'network.visibility', payload: { visible } });
      return { visible };
    });
  }

  /** Les autres tontines visibles et crédibles : nom, score, nombre de membres, rien d'autre. */
  async directory(userId: string, groupId: string) {
    const root = await presidedRoot(this.db, userId, groupId);
    await this.requireListed(this.db, root);
    const { rows } = await this.db.query<{ side: Side }>(
      `SELECT json_build_object('root', l.group_id, 'name', g.name, 'memberCount',
                (SELECT count(*)::int FROM memberships WHERE group_id = g.id AND status = 'active')) AS side
       FROM tontine_listings l JOIN groups g ON g.id = tontine_current(l.group_id)
       WHERE l.visible AND l.group_id <> $1
         AND NOT EXISTS (SELECT 1 FROM memberships WHERE group_id = g.id AND user_id = $2 AND role = 'president')
         AND NOT EXISTS (SELECT 1 FROM tontine_links k WHERE k.status IN ('pending', 'accepted')
                         AND $1 IN (k.group_id, k.target_group_id) AND l.group_id IN (k.group_id, k.target_group_id))
       ORDER BY l.updated_at DESC LIMIT 200`,
      [root, userId],
    );
    const scores = await this.scores.ofTontines(rows.map((r) => r.side.root));
    return rows
      .map((r) => ({ id: r.side.root, ...this.publicCard(r.side), ...scores.get(r.side.root)! }))
      .filter(isCredible)
      .sort((a, b) => b.score! - a.score!)
      .slice(0, 50);
  }

  async request(actor: UserActor, groupId: string, targetRoot: string) {
    return this.db
      .transaction(actor, async (q) => {
        const root = await presidedRoot(q, actor.id, groupId);
        await this.requireListed(q, root);
        const listed = await q.query('SELECT 1 FROM tontine_listings WHERE group_id = $1 AND visible', [targetRoot]);
        if (!listed.rowCount || targetRoot === root) throw new NotFoundException('Tontine introuvable.');
        requireCredible(await this.scores.ofTontines([root, targetRoot], q), root, targetRoot);
        const [mine, other] = [await sideOf(q, root), await sideOf(q, targetRoot)];
        if (other.presidentId === actor.id) throw new ConflictException('Vous présidez déjà les deux tontines.');
        const past = await q.query<{ pending: number; refused: boolean }>(
          `SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending,
                  coalesce(bool_or(target_group_id = $2 AND status = 'declined'
                                   AND decided_at > now() - make_interval(days => ${RETRY_DAYS})), false) AS refused
           FROM tontine_links WHERE group_id = $1`,
          [root, targetRoot],
        );
        if (past.rows[0].refused) {
          throw new ConflictException(`Cette tontine a refusé. Vous pourrez redemander après ${RETRY_DAYS} jours.`);
        }
        if (past.rows[0].pending >= MAX_PENDING) {
          throw new HttpException(`Au plus ${MAX_PENDING} demandes en attente.`, HttpStatus.TOO_MANY_REQUESTS);
        }
        const { rows } = await q.query<{ id: string }>(
          'INSERT INTO tontine_links (group_id, target_group_id, requested_by) VALUES ($1, $2, $3) RETURNING id',
          [root, targetRoot, actor.id],
        );
        await auditSides(q, actor, 'network.link_requested', rows[0].id, [mine, other]);
        return { linkId: rows[0].id, status: 'pending' };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_tontine_links_pair')) {
          throw new ConflictException('Une demande existe déjà entre ces deux tontines.');
        }
        throw e;
      });
  }

  async decide(actor: UserActor, linkId: string, decision: LinkDecision) {
    return this.db.transaction(actor, async (q) => {
      const { link, mine, other } = await lockLink(q, actor.id, linkId);
      const incoming = link.target.root === mine.root;
      const allowed =
        decision === 'end' ? link.status === 'accepted' : link.status === 'pending' && incoming === (decision !== 'cancel');
      if (!allowed) throw new ConflictException('Cette demande a déjà reçu une réponse.');
      if (decision === 'accept') requireCredible(await this.scores.ofTontines([mine.root, other.root], q), mine.root, other.root);
      const status = ({ accept: 'accepted', decline: 'declined', cancel: 'cancelled', end: 'ended' } as const)[decision];
      await q.query('UPDATE tontine_links SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1', [
        linkId, status, actor.id,
      ]);
      await auditSides(q, actor, `network.link_${status}`, linkId, [mine, other]);
      return { linkId, status };
    });
  }

  private publicCard = (s: Side) => ({ name: s.name, memberCount: s.memberCount });

  /** Pour voir les autres et leur écrire, il faut accepter d'être vu. */
  private async requireListed(q: Queryable, root: string) {
    requireCredible(await this.scores.ofTontines([root], q), root);
    const { rowCount } = await q.query('SELECT 1 FROM tontine_listings WHERE group_id = $1 AND visible', [root]);
    if (!rowCount) throw new ConflictException("Rendez d'abord votre tontine visible des autres présidents.");
  }
}
