import { Injectable } from '@nestjs/common';
import { Db } from '../infra/database.js';
import { iso } from '../common/iso.js';

/** Lecture et vérification du journal infalsifiable. */
@Injectable()
export class AuditLogService {
  constructor(private readonly db: Db) {}

  async auditEvents(chainId: string, beforeSeq: number | null, limit: number) {
    return this.recentEvents(chainId, limit, beforeSeq);
  }

  async verifyChain(chainId: string) {
    const { rows } = await this.db.query<{ broken: string | null; events: number }>(
      `SELECT audit_verify_chain($1) AS broken, (SELECT count(*)::int FROM audit_log WHERE chain_id = $1) AS events`,
      [chainId],
    );
    return { chainId, events: rows[0].events, intact: rows[0].broken === null, firstInvalidSeq: rows[0].broken };
  }

  /** Les actions de l'équipe, toutes chaînes confondues. */
  async staffActions(limit: number) {
    const { rows } = await this.db.query<{
      chain_id: string;
      seq: string;
      action: string;
      payload: string;
      created_at: Date;
      staff_name: string | null;
      staff_email: string | null;
    }>(
      `SELECT a.chain_id, a.seq, a.action, a.payload, a.created_at, s.full_name AS staff_name, s.email AS staff_email
       FROM audit_log a LEFT JOIN staff s ON s.id = a.actor_id
       WHERE a.actor_type = 'staff' ORDER BY a.created_at DESC, a.id DESC LIMIT $1`,
      [limit],
    );
    return rows.map((r) => ({
      chainId: r.chain_id,
      seq: Number(r.seq),
      action: r.action,
      payload: r.payload,
      createdAt: iso(r.created_at),
      staff: r.staff_name ? `${r.staff_name} (${r.staff_email})` : null,
    }));
  }

  /** Les derniers événements d'une chaîne, du plus récent au plus ancien. */
  async recentEvents(chainId: string, limit: number, beforeSeq: number | null = null) {
    const { rows } = await this.db.query<{
      seq: string;
      action: string;
      actor_type: string;
      actor_name: string | null;
      payload: string;
      hash: string;
      created_at: Date;
    }>(
      `SELECT a.seq, a.action, a.actor_type, a.payload, a.hash, a.created_at,
              CASE a.actor_type WHEN 'user' THEN u.full_name WHEN 'staff' THEN 'Équipe : ' || s.full_name END AS actor_name
       FROM audit_log a
       LEFT JOIN users u ON a.actor_type = 'user' AND u.id = a.actor_id
       LEFT JOIN staff s ON a.actor_type = 'staff' AND s.id = a.actor_id
       WHERE a.chain_id = $1 AND ($2::bigint IS NULL OR a.seq < $2)
       ORDER BY a.seq DESC LIMIT $3`,
      [chainId, beforeSeq, Math.min(limit, 200)],
    );
    return rows.map((r) => ({
      seq: Number(r.seq),
      action: r.action,
      actorType: r.actor_type,
      actorName: r.actor_name,
      payload: r.payload,
      hash: r.hash,
      createdAt: iso(r.created_at),
    }));
  }
}
