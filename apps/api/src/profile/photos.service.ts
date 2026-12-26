import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { appendAudit, Db, type Actor, type Queryable } from '../infra/database.js';
import { cleanImage } from './clean-image.js';

/** Motifs de retrait par l'équipe ; les apps les disent au membre dans sa langue. */
export const PHOTO_REMOVAL_REASONS = ['no_face', 'not_you', 'offensive'] as const;
export type PhotoRemovalReason = (typeof PHOTO_REMOVAL_REASONS)[number];

export const MAX_PHOTO_BYTES = 600_000;

/** Chaque participant d'une tontine se fait reconnaître : pas de participation sans photo. */
export async function requirePhoto(q: Queryable, userId: string): Promise<void> {
  const { rowCount } = await q.query('SELECT 1 FROM user_photos WHERE user_id = $1 AND removed_at IS NULL', [userId]);
  if (!rowCount) throw new ConflictException('Ajoutez votre photo pour participer à une tontine.');
}

@Injectable()
export class PhotosService {
  constructor(private readonly db: Db) {}

  /** Ajoute ma photo, ou remplace l'ancienne (qui est effacée). */
  async set(actor: Actor & { id: string }, body: unknown) {
    if (!Buffer.isBuffer(body) || body.length === 0) throw new BadRequestException('Envoyez une photo (JPEG ou PNG).');
    if (body.length > MAX_PHOTO_BYTES) throw new BadRequestException('Photo trop lourde : 600 Ko au plus.');
    const image = cleanImage(body);
    if (!image) throw new BadRequestException('Ce fichier n’est pas une photo JPEG ou PNG.');
    const sha256 = createHash('sha256').update(image.bytes).digest('hex');
    return this.db.transaction(actor, async (q) => {
      const { rows } = await q.query<{ photo: string }>(
        `INSERT INTO user_photos (user_id, content_type, bytes, sha256) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE
           SET content_type = excluded.content_type, bytes = excluded.bytes, sha256 = excluded.sha256, updated_at = now(),
               removed_at = NULL, removed_reason = NULL
         RETURNING '/users/' || user_id || '/photo?v=' || left(sha256, 12) AS photo`,
        [actor.id, image.type, image.bytes, sha256],
      );
      await appendAudit(q, { groupId: null, actor, action: 'user.photo_set', payload: { sha256 } });
      return rows[0];
    });
  }

  /** La photo d'un membre, visible de lui-même et de ceux qui partagent une tontine avec lui (404 sinon). */
  async get(viewerId: string, userId: string) {
    const { rows } = await this.db.query<{ bytes: Buffer; content_type: string; sha256: string }>(
      `SELECT ph.bytes, ph.content_type, ph.sha256 FROM user_photos ph
       WHERE ph.user_id = $2 AND ph.removed_at IS NULL
         AND ($1 = $2 OR EXISTS (
           SELECT 1 FROM memberships mine JOIN memberships theirs ON theirs.group_id = mine.group_id
           WHERE mine.user_id = $1 AND mine.status = 'active' AND theirs.user_id = $2 AND theirs.status = 'active'))`,
      [viewerId, userId],
    );
    if (!rows[0]) throw new NotFoundException('Photo introuvable.');
    return rows[0];
  }

  /** La photo d'un membre, vue par l'équipe (rôles qui aident les membres). */
  async getForStaff(userId: string) {
    const { rows } = await this.db.query<{ bytes: Buffer; content_type: string }>(
      'SELECT bytes, content_type FROM user_photos WHERE user_id = $1 AND removed_at IS NULL',
      [userId],
    );
    if (!rows[0]) throw new NotFoundException('Photo introuvable.');
    return rows[0];
  }

  /**
   * L'équipe retire une photo : l'image est effacée, le membre voit le motif et doit en mettre une autre.
   * [version] : la photo que l'agent avait sous les yeux ; si le membre l'a changée entre-temps, on ne touche à rien.
   */
  async remove(staffId: string, userId: string, reason: PhotoRemovalReason, version: string) {
    const actor = { type: 'staff' as const, id: staffId };
    return this.db.transaction(actor, async (q) => {
      const { rows } = await q.query<{ sha256: string }>(
        'SELECT sha256 FROM user_photos WHERE user_id = $1 AND removed_at IS NULL FOR UPDATE',
        [userId],
      );
      if (!rows[0]) throw new NotFoundException('Ce membre n’a pas de photo.');
      if (!rows[0].sha256.startsWith(version)) {
        throw new ConflictException('Le membre a changé sa photo entre-temps : rechargez la page avant de décider.');
      }
      await q.query(
        `UPDATE user_photos SET bytes = NULL, sha256 = NULL, content_type = NULL,
                removed_at = now(), removed_reason = $2 WHERE user_id = $1`,
        [userId, reason],
      );
      await appendAudit(q, {
        groupId: null,
        actor,
        action: 'staff.user_photo_removed',
        payload: { user_id: userId, reason, sha256: rows[0].sha256 },
      });
      return { removed: true };
    });
  }
}
