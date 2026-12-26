import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { admitMember } from '../groups/admission.js';
import { appendAudit, Db, isUniqueViolation } from '../infra/database.js';
import { requirePhoto } from '../profile/photos.service.js';
import { ScoresService } from '../scores/scores.service.js';
import { lockLink, requireCredible, type UserActor } from './link.js';

export type RecommendationDecision = 'agree' | 'join' | 'approve' | 'decline';

/** Un président recommande un membre à une tontine connectée ; le membre décide pour lui-même. */
@Injectable()
export class RecommendationsService {
  constructor(
    private readonly db: Db,
    private readonly scores: ScoresService,
  ) {}

  /** Membres recommandés à cette tontine, seulement après leur accord. */
  async received(root: string) {
    const { rows } = await this.db.query<{ id: string; user_id: string; full_name: string; tontine: string }>(
      `SELECT r.id, r.user_id, u.full_name, g.name AS tontine
       FROM member_recommendations r
       JOIN users u ON u.id = r.user_id
       JOIN groups g ON g.id = tontine_current(r.from_group_id)
       JOIN groups t ON t.id = r.group_id AND t.status = 'draft'
       WHERE r.group_id = tontine_current($1) AND r.status = 'agreed' ORDER BY r.updated_at`,
      [root],
    );
    const scores = await this.scores.ofUsers(rows.map((r) => r.user_id));
    return rows.map((r) => ({ id: r.id, fullName: r.full_name, tontine: r.tontine, ...scores.get(r.user_id)! }));
  }

  /** Mes recommandations : où elles en sont, sans dire qui a refusé. */
  async sent(root: string) {
    const { rows } = await this.db.query<{ id: string; full_name: string; tontine: string; status: string }>(
      `SELECT r.id, u.full_name, t.name AS tontine, r.status
       FROM member_recommendations r JOIN users u ON u.id = r.user_id JOIN groups t ON t.id = r.group_id
       WHERE r.from_group_id = $1 ORDER BY r.created_at DESC LIMIT 20`,
      [root],
    );
    return rows.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      tontine: r.tontine,
      status: r.status === 'joined' || r.status === 'declined' ? r.status : 'pending',
    }));
  }

  async recommend(actor: UserActor, linkId: string, membershipId: string) {
    return this.db
      .transaction(actor, async (q) => {
        const { link, mine, other } = await lockLink(q, actor.id, linkId);
        if (link.status !== 'accepted') throw new ConflictException('Les deux tontines ne sont pas connectées.');
        requireCredible(await this.scores.ofTontines([mine.root, other.root], q), mine.root, other.root);
        if (other.freeSeats < 1) throw new ConflictException("L'autre tontine n'a pas de place libre en ce moment.");
        const member = await q.query<{ user_id: string }>(
          `SELECT user_id FROM memberships WHERE id = $1 AND group_id = $2 AND status = 'active'`,
          [membershipId, mine.current],
        );
        const userId = member.rows[0]?.user_id;
        if (!userId || userId === actor.id) throw new NotFoundException('Membre introuvable.');
        const { rows } = await q.query<{ id: string }>(
          `INSERT INTO member_recommendations (link_id, from_group_id, group_id, user_id, recommended_by)
           SELECT $1, $2, $3, $4, $5
           WHERE NOT EXISTS (SELECT 1 FROM memberships WHERE group_id = $3 AND user_id = $4)
           RETURNING id`,
          [linkId, mine.root, other.current, userId, actor.id],
        );
        // Même réponse que pour une recommandation déjà faite : ne dit pas qui est dans l'autre tontine
        if (!rows[0]) throw new ConflictException('Ce membre ne peut pas être recommandé à cette tontine.');
        await this.audit(q, actor, rows[0].id, 'proposed');
        return { id: rows[0].id };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e)) throw new ConflictException('Ce membre ne peut pas être recommandé à cette tontine.');
        throw e;
      });
  }

  /** Ce qu'on me propose, avec les règles de la tontine à connaître avant de dire oui. */
  async mine(userId: string) {
    const { rows } = await this.db.query(
      `SELECT r.id, r.status, t.name AS tontine, t.currency, t.contribution_amount_minor::float8 AS "contributionAmountMinor",
              t.frequency, t.start_date::text AS "startDate", t.president_fee_bps AS "presidentFeeBps",
              t.max_members AS "maxMembers", f.name AS "fromTontine", by.full_name AS "recommendedBy",
              (SELECT count(*)::int FROM memberships WHERE group_id = t.id AND status = 'active') AS "memberCount",
              (SELECT u.full_name FROM memberships p JOIN users u ON u.id = p.user_id
               WHERE p.group_id = t.id AND p.role = 'president' AND p.status = 'active') AS "presidentName"
       FROM member_recommendations r
       JOIN groups t ON t.id = r.group_id AND t.status = 'draft'
       JOIN groups f ON f.id = tontine_current(r.from_group_id)
       JOIN users by ON by.id = r.recommended_by
       WHERE r.user_id = $1 AND r.status IN ('proposed', 'agreed', 'approved') ORDER BY r.created_at`,
      [userId],
    );
    return rows;
  }

  async decide(actor: UserActor, id: string, decision: RecommendationDecision) {
    return this.db.transaction(actor, async (q) => {
      const { rows } = await q.query<{ user_id: string; group_id: string; status: string; president: boolean }>(
        `SELECT r.user_id, r.group_id, r.status,
                EXISTS (SELECT 1 FROM memberships p WHERE p.group_id = r.group_id AND p.user_id = $2
                        AND p.role = 'president' AND p.status = 'active') AS president
         FROM member_recommendations r WHERE r.id = $1 FOR UPDATE`,
        [id, actor.id],
      );
      const r = rows[0];
      const candidate = r?.user_id === actor.id;
      // Avant l'accord du membre, l'autre président ne sait même pas qu'il y a une recommandation
      if (!r || (!candidate && (!r.president || r.status === 'proposed'))) {
        throw new NotFoundException('Recommandation introuvable.');
      }
      const next = candidate
        ? { agree: ['proposed', 'agreed'], join: ['approved', 'joined'], decline: [r.status, 'declined'], approve: null }[decision]
        : { approve: ['agreed', 'approved'], decline: ['agreed', 'declined'], agree: null, join: null }[decision];
      if (!next || next[0] !== r.status || r.status === 'joined' || r.status === 'declined') {
        throw new ConflictException('Cette recommandation a déjà reçu une réponse.');
      }
      if (decision === 'agree') await requirePhoto(q, actor.id);
      if (decision === 'join') await admitMember(q, r.group_id, actor.id);
      await q.query('UPDATE member_recommendations SET status = $2, updated_at = now() WHERE id = $1', [id, next[1]]);
      await this.audit(q, actor, id, next[1]);
      return { id, status: next[1], groupId: next[1] === 'joined' ? r.group_id : null };
    });
  }

  /** Chaîne de l'auteur, pas du groupe : un refus ne regarde pas les autres membres. */
  private audit(q: Parameters<typeof appendAudit>[0], actor: UserActor, id: string, status: string) {
    return appendAudit(q, { groupId: null, actor, action: `network.recommendation_${status}`, payload: { recommendation_id: id } });
  }
}
