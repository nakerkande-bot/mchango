import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Db, isUniqueViolation, type Actor, type Queryable } from '../infra/database.js';
import { activeAccounts, collectionView, proposalView, type CollectionAccountInput } from './collection-accounts.js';
import { activeMembership, requireMember } from './membership.js';

type UserActor = Actor & { id: string };

/**
 * Numéro de collecte perdu après le démarrage (spec/president-collecteur.md) : retiré tout de suite,
 * remplacé seulement avec l'accord de plus de la moitié des autres membres. Sinon, quelqu'un qui
 * prend le compte du président détournerait tous les paiements. Le journal est tenu par la base,
 * numéros masqués (db/036).
 */
@Injectable()
export class CollectionAccountsService {
  constructor(private readonly db: Db) {}

  /** Le président retire un numéro perdu : plus personne ne peut payer dessus. */
  async lose(actor: UserActor, groupId: string, accountId: string) {
    return this.db.transaction(actor, async (q) => {
      const me = await this.lockAsPresident(q, actor.id, groupId, ['active', 'suspended']);
      const { rows } = await q.query<{ status: string }>(
        'SELECT status FROM collection_accounts WHERE id = $1 AND group_id = $2',
        [accountId, groupId],
      );
      if (!rows[0]) throw new NotFoundException('Numéro introuvable.');
      if (rows[0].status !== 'active') throw new ConflictException('Ce numéro est déjà retiré.');
      await q.query(`UPDATE collection_accounts SET status = 'lost', retired_at = now() WHERE id = $1`, [accountId]);
      return collectionView(q, groupId, me.id);
    });
  }

  /** Après une perte, le président propose un nouveau numéro. Il ne sert pas avant l'accord des membres. */
  async propose(actor: UserActor, groupId: string, input: CollectionAccountInput) {
    return this.db
      .transaction(actor, async (q) => {
        const me = await this.lockAsPresident(q, actor.id, groupId, ['active']);
        const { rows } = await q.query<{ missing: number; was_lost: boolean }>(
          `SELECT (count(*) FILTER (WHERE status = 'lost') - count(*) FILTER (WHERE proposal_id IS NOT NULL))::int AS missing,
                  coalesce(bool_or(status = 'lost' AND phone = $2), false) AS was_lost
           FROM collection_accounts WHERE group_id = $1`,
          [groupId, input.phone],
        );
        if (rows[0].missing <= 0) {
          throw new ConflictException("Un nouveau numéro se propose seulement après la perte d'un numéro.");
        }
        if (rows[0].was_lost) throw new ConflictException('Ce numéro a été déclaré perdu : donnez-en un autre.');
        const current = await activeAccounts(q, groupId);
        if (current.some((a) => a.operator === input.operator || a.phone === input.phone)) {
          throw new ConflictException('Vous avez déjà un numéro chez cet opérateur : choisissez-en un autre.');
        }
        const inserted = await q.query<{ id: string }>(
          `INSERT INTO collection_account_proposals (group_id, proposed_by, operator, phone, holder_name)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [groupId, me.id, input.operator, input.phone, input.holderName],
        );
        return proposalView(q, inserted.rows[0].id, me.id);
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_collection_proposal_pending')) {
          throw new ConflictException('Un numéro est déjà proposé : attendez la réponse des membres.');
        }
        throw e;
      });
  }

  /** Un autre membre accepte ou refuse, une seule fois. La majorité met le numéro en service. */
  async decide(actor: UserActor, proposalId: string, decision: 'accept' | 'refuse') {
    return this.db
      .transaction(actor, async (q) => {
        const notFound = new NotFoundException('Proposition introuvable.');
        const found = await q.query<{ group_id: string }>('SELECT group_id FROM collection_account_proposals WHERE id = $1', [
          proposalId,
        ]);
        const groupId = found.rows[0]?.group_id;
        const me = groupId ? await activeMembership(q, actor.id, groupId) : null;
        if (!groupId || !me) throw notFound;
        if (me.role === 'president') throw new ForbiddenException('Le président ne vote pas pour son propre numéro.');
        // Le groupe d'abord, comme partout ; puis la proposition : deux accords au même instant se comptent l'un après l'autre
        const group = await q.query<{ status: string }>('SELECT status FROM groups WHERE id = $1 FOR SHARE', [groupId]);
        if (group.rows[0].status !== 'active') throw new ConflictException("La tontine n'est pas en cours.");
        const { rows } = await q.query<{ status: string }>(
          'SELECT status FROM collection_account_proposals WHERE id = $1 FOR UPDATE',
          [proposalId],
        );
        if (rows[0].status !== 'pending') throw new ConflictException('Cette proposition est déjà close.');

        await q.query(
          'INSERT INTO collection_account_votes (proposal_id, group_id, membership_id, accepted) VALUES ($1, $2, $3, $4)',
          [proposalId, groupId, me.id, decision === 'accept'],
        );
        const p = await proposalView(q, proposalId, me.id);
        if (p.accepted >= p.needed) {
          await this.close(q, proposalId, 'accepted');
          await q.query(
            `INSERT INTO collection_accounts (group_id, operator, phone, holder_name, proposal_id)
             SELECT group_id, operator, phone, holder_name, id FROM collection_account_proposals WHERE id = $1`,
            [proposalId],
          );
          return { ...p, status: 'accepted' as const };
        }
        // Même si tous les autres acceptaient, la majorité ne serait plus atteinte
        if (p.voters - p.refused < p.needed) {
          await this.close(q, proposalId, 'cancelled');
          return { ...p, status: 'cancelled' as const };
        }
        return p;
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_collection_vote')) throw new ConflictException('Vous avez déjà répondu.');
        throw e;
      });
  }

  private async close(q: Queryable, proposalId: string, status: 'accepted' | 'cancelled') {
    await q.query('UPDATE collection_account_proposals SET status = $2, decided_at = now() WHERE id = $1', [proposalId, status]);
  }

  private async lockAsPresident(q: Queryable, userId: string, groupId: string, allowed: string[]) {
    const me = await requireMember(q, userId, groupId);
    if (me.role !== 'president') throw new ForbiddenException('Seul le président gère les numéros de collecte.');
    const { rows } = await q.query<{ status: string; payout_mode: string }>(
      'SELECT status, payout_mode FROM groups WHERE id = $1 FOR UPDATE',
      [groupId],
    );
    if (rows[0].payout_mode !== 'president') {
      throw new ConflictException('Dans cette tontine, les membres paient directement le bénéficiaire.');
    }
    if (rows[0].status === 'draft') {
      throw new ConflictException("La tontine n'a pas démarré : changez simplement le numéro dans ses règles.");
    }
    if (!allowed.includes(rows[0].status)) throw new ConflictException("La tontine n'est pas en cours.");
    return me;
  }
}
