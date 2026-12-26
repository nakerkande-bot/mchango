import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Db, isUniqueViolation } from '../infra/database.js';
import { ScoresService } from '../scores/scores.service.js';
import { auditSides, lockLink, requireCredible, type UserActor } from './link.js';

/** Achats groupés proposés d'une tontine à une autre. Les commandes comptent pour le même palier. */
@Injectable()
export class OffersBetweenTontines {
  constructor(
    private readonly db: Db,
    private readonly scores: ScoresService,
  ) {}

  /** Offres reçues, encore ouvertes, ni écartées ni déjà montrées aux membres. */
  async received(root: string) {
    const { rows } = await this.db.query<{
      id: string; offer_id: string; title: string; unit_label: string; tontine: string; ends_at: Date;
    }>(
      `SELECT p.id, p.offer_id, o.title, o.unit_label, o.ends_at, g.name AS tontine
       FROM link_offers p
       JOIN tontine_links l ON l.id = p.link_id AND l.status = 'accepted'
       JOIN offers o ON o.id = p.offer_id AND o.status = 'open' AND o.ends_at > now()
       JOIN groups g ON g.id = tontine_current(p.from_group_id)
       WHERE $1 IN (l.group_id, l.target_group_id) AND p.from_group_id <> $1 AND p.dismissed_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM shares s WHERE s.offer_id = p.offer_id AND s.group_id = tontine_current($1))
       ORDER BY o.ends_at LIMIT 20`,
      [root],
    );
    return rows.map((r) => ({
      id: r.id,
      offerId: r.offer_id,
      title: r.title,
      unitLabel: r.unit_label,
      tontine: r.tontine,
      endsAt: r.ends_at.toISOString(),
    }));
  }

  async propose(actor: UserActor, linkId: string, offerId: string) {
    return this.db
      .transaction(actor, async (q) => {
        const { link, mine, other } = await lockLink(q, actor.id, linkId);
        if (link.status !== 'accepted') throw new ConflictException('Les deux tontines ne sont pas connectées.');
        requireCredible(await this.scores.ofTontines([mine.root, other.root], q), mine.root, other.root);
        const shared = await q.query(
          `SELECT 1 FROM shares s JOIN offers o ON o.id = s.offer_id AND o.status = 'open' AND o.ends_at > now()
           WHERE s.offer_id = $1 AND s.group_id = $2`,
          [offerId, mine.current],
        );
        if (!shared.rowCount) throw new ConflictException("Proposez d'abord cette offre à votre tontine.");
        const { rows } = await q.query<{ id: string }>(
          'INSERT INTO link_offers (link_id, offer_id, from_group_id, proposed_by) VALUES ($1, $2, $3, $4) RETURNING id',
          [linkId, offerId, mine.root, actor.id],
        );
        await auditSides(q, actor, 'network.offer_proposed', linkId, [mine, other]);
        return { id: rows[0].id };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e)) throw new ConflictException('Cette offre est déjà proposée à cette tontine.');
        throw e;
      });
  }

  /** « Non merci » : l'offre reste disponible, elle n'est plus montrée ici. */
  async dismiss(actor: UserActor, id: string) {
    return this.db.transaction(actor, async (q) => {
      const { rows } = await q.query<{ link_id: string; from_group_id: string }>(
        'SELECT link_id, from_group_id FROM link_offers WHERE id = $1',
        [id],
      );
      if (!rows[0]) throw new NotFoundException('Proposition introuvable.');
      const { mine } = await lockLink(q, actor.id, rows[0].link_id);
      if (mine.root === rows[0].from_group_id) throw new NotFoundException('Proposition introuvable.');
      await q.query('UPDATE link_offers SET dismissed_at = coalesce(dismissed_at, now()) WHERE id = $1', [id]);
      return { id };
    });
  }
}
