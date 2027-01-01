import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { appendAudit, Db, isUniqueViolation, type Actor, type Queryable } from '../infra/database.js';
import { accountsToWrite, activeAccounts, requireAccount, writeAccounts, type CollectionAccountInput } from './collection-accounts.js';
import { dueDateSql } from './due-date.js';
import { DRAW_ALGORITHM, drawTurnOrder, membersHash } from './draw.js';
import { GROUP_COLUMNS, toGroup, type GroupRow } from './groups.service.js';
import { requirePhoto } from '../profile/photos.service.js';
import { activeMembership, TODAY_DRC_SQL } from './membership.js';
import { termsState, termsVersion } from './terms.js';

type UserActor = Actor & { id: string };

export interface UpdateGroupInput {
  name?: string;
  contributionAmountMinor?: number;
  frequency?: 'daily' | 'weekly' | 'monthly';
  startDate?: string;
  maxMembers?: number;
  payday?: number | null;
  paydayShift?: 'before' | 'after';
  presidentFeeBps?: number;
  payoutMode?: 'direct_to_beneficiary' | 'president';
  collectionAccounts?: CollectionAccountInput[];
}

/** Violation d'une contrainte CHECK de PostgreSQL. */
const CHECK_VIOLATION = '23514';

/** Préparation et démarrage d'un groupe : réservé au président, tant que le groupe est en brouillon. */
@Injectable()
export class GroupLifecycleService {
  constructor(private readonly db: Db) {}

  async update(actor: UserActor, groupId: string, input: UpdateGroupInput) {
    return this.db.transaction(actor, async (q) => {
      await this.lockDraftAsPresident(q, actor.id, groupId);
      if (input.maxMembers !== undefined && input.maxMembers < (await this.activeIds(q, groupId)).length) {
        throw new ConflictException('Le groupe compte déjà plus de membres que ce maximum.');
      }
      // payday : absent = inchangé ; null = retiré ; nombre = fixé (avec la règle de report)
      const paydayGiven = input.payday !== undefined;
      const now = await q.query<{ payout_mode: string }>('SELECT payout_mode FROM groups WHERE id = $1', [groupId]);
      const accounts = accountsToWrite(
        input.payoutMode ?? now.rows[0].payout_mode,
        input.collectionAccounts,
        (await activeAccounts(q, groupId)).length > 0,
      );
      const { rows } = await q
        .query<GroupRow>(
          `UPDATE groups AS g SET
             name = coalesce($2, name),
             contribution_amount_minor = coalesce($3::bigint, contribution_amount_minor),
             frequency = coalesce($4::frequency_type, frequency),
             start_date = coalesce($5::date, start_date),
             max_members = coalesce($6::int, max_members),
             president_fee_bps = coalesce($10::smallint, president_fee_bps),
             payout_mode = coalesce($11::payout_mode_type, payout_mode),
             payday = CASE WHEN $7::boolean THEN $8::smallint ELSE payday END,
             -- La règle de report n'existe qu'avec un jour de paie (contrainte groups_payday_rules)
             payday_shift = CASE
               WHEN (CASE WHEN $7::boolean THEN $8::smallint ELSE payday END) IS NULL THEN NULL
               ELSE coalesce($9::payday_shift, payday_shift, 'before') END
           WHERE id = $1
           RETURNING ${GROUP_COLUMNS}`,
          [
            groupId,
            input.name ?? null,
            input.contributionAmountMinor ?? null,
            input.frequency ?? null,
            input.startDate ?? null,
            input.maxMembers ?? null,
            paydayGiven,
            input.payday ?? null,
            input.paydayShift ?? null,
            input.presidentFeeBps ?? null,
            input.payoutMode ?? null,
          ],
        )
        .catch((e: { code?: string; constraint?: string }) => {
          if (e?.code === CHECK_VIOLATION && e.constraint === 'groups_payday_rules') {
            throw new BadRequestException(
              'Le jour de paie ne concerne que les tontines mensuelles de la catégorie « Travailleurs ». ' +
                'Retirez-le avant de changer la fréquence.',
            );
          }
          throw e;
        });
      if (accounts) await writeAccounts(q, groupId, accounts);
      return { ...toGroup(rows[0]), collectionAccounts: await activeAccounts(q, groupId) };
    });
  }

  /** Ordre choisi par le président : la liste doit contenir chaque membre actif une fois. */
  async setChosenOrder(actor: UserActor, groupId: string, membershipIds: string[]) {
    return this.db.transaction(actor, async (q) => {
      await this.lockDraftAsPresident(q, actor.id, groupId);
      const active = await this.activeIds(q, groupId);
      const given = membershipIds.map((id) => id.toLowerCase());
      if (
        given.length !== active.length ||
        new Set(given).size !== given.length ||
        given.some((id) => !active.includes(id))
      ) {
        throw new BadRequestException("La liste doit contenir chaque membre actif du groupe, une seule fois.");
      }
      await this.applyOrder(q, groupId, given);
      // Graine et membres d'un éventuel tirage précédent restent visibles : on voit qu'un
      // tirage a eu lieu puis a été remplacé, et il ne peut pas être relancé avec les mêmes membres.
      await q.query(`UPDATE groups SET turn_order_mode = 'chosen' WHERE id = $1`, [groupId]);
      await appendAudit(q, {
        groupId,
        actor,
        action: 'group.turn_order_set',
        payload: { mode: 'chosen', order: given },
      });
      return { mode: 'chosen' as const, order: await this.orderView(q, groupId) };
    });
  }

  /**
   * Tirage au sort vérifiable : graine aléatoire publiée, algorithme déterministe (spec/draw.md).
   * Un seul tirage par liste de membres : le président ne peut pas relancer jusqu'à obtenir
   * l'ordre qui l'arrange. Il ne redevient possible que si les membres changent.
   */
  async draw(actor: UserActor, groupId: string) {
    return this.db.transaction(actor, async (q) => {
      await this.lockDraftAsPresident(q, actor.id, groupId);
      const active = await this.activeIds(q, groupId);
      if (active.length < 2) throw new ConflictException('Il faut au moins 2 membres pour le tirage.');

      const hash = membersHash(active);
      const previous = await q.query<{ turn_order_mode: string | null; draw_members_hash: string | null }>(
        'SELECT turn_order_mode, draw_members_hash FROM groups WHERE id = $1',
        [groupId],
      );
      if (previous.rows[0].draw_members_hash === hash) {
        throw new ConflictException(
          'Le tirage a déjà eu lieu pour ces membres. Il ne peut être refait que si la liste des membres change.',
        );
      }

      const seed = randomBytes(32).toString('hex');
      const order = drawTurnOrder(active, seed);
      await this.applyOrder(q, groupId, order);
      // Le hash des membres est gardé même si le président passe ensuite à un ordre choisi :
      // il ne pourra pas retirer au sort avec les mêmes membres.
      await q.query(
        `UPDATE groups SET turn_order_mode = 'draw', draw_seed = $2, draw_members_hash = $3
         WHERE id = $1`,
        [groupId, seed, hash],
      );
      await appendAudit(q, {
        groupId,
        actor,
        action: 'group.turn_order_set',
        payload: { mode: 'draw', algorithm: DRAW_ALGORITHM, seed, members_hash: hash, order },
      });
      return {
        mode: 'draw' as const,
        algorithm: DRAW_ALGORITHM,
        seed,
        membersHash: hash,
        order: await this.orderView(q, groupId),
      };
    });
  }

  /** Démarre le groupe : un cycle par membre, dans l'ordre des tours. Les invitations sont closes. */
  async start(actor: UserActor, groupId: string) {
    return this.db.transaction(actor, async (q) => {
      await this.lockDraftAsPresident(q, actor.id, groupId);
      const check = await q.query<{ members: number; ordered: number; max_turn: number | null; date_ok: boolean }>(
        `SELECT count(*)::int AS members, count(m.turn_order)::int AS ordered,
                max(m.turn_order) AS max_turn,
                (SELECT start_date >= ${TODAY_DRC_SQL} FROM groups WHERE id = $1) AS date_ok
         FROM memberships m WHERE m.group_id = $1 AND m.status = 'active'`,
        [groupId],
      );
      const { members, ordered, max_turn, date_ok } = check.rows[0];
      if (members < 2) throw new ConflictException('Il faut au moins 2 membres pour démarrer.');
      // turn_order unique et > 0 : count = max = N équivaut à « exactement 1..N »
      if (ordered !== members || max_turn !== members) {
        throw new ConflictException(
          "Fixez l'ordre des tours (choisi ou tiré au sort) pour tous les membres avant de démarrer.",
        );
      }
      if (!date_ok) {
        throw new ConflictException('La date de début est passée : modifiez-la avant de démarrer.');
      }
      await requireAccount(q, groupId);
      // Chaque membre a signé le règlement actuel (montant, date, ordre des tours)
      const terms = await termsState(q, groupId);
      if (!terms.allSigned) {
        throw new ConflictException(
          `Tous les membres doivent signer le règlement avant le démarrage. Manque : ${terms.missing
            .map((m) => m.fullName)
            .join(', ')}.`,
        );
      }

      await q.query(
        `INSERT INTO cycles (group_id, cycle_number, due_date, beneficiary_membership_id, status)
         SELECT m.group_id, m.turn_order,
                ${dueDateSql('m.turn_order - 1')},
                m.id,
                (CASE WHEN m.turn_order = 1 THEN 'open' ELSE 'upcoming' END)::cycle_status
         FROM memberships m JOIN groups g ON g.id = m.group_id
         WHERE m.group_id = $1 AND m.status = 'active'`,
        [groupId],
      );
      await q.query(`UPDATE groups SET status = 'active', started_at = now() WHERE id = $1`, [groupId]);
      await q.query(
        'UPDATE invitations SET revoked_at = now() WHERE group_id = $1 AND revoked_at IS NULL',
        [groupId],
      );
      const group = await q.query<GroupRow>(`SELECT ${GROUP_COLUMNS} FROM groups g WHERE g.id = $1`, [groupId]);
      return { ...toGroup(group.rows[0]), cycleCount: members };
    });
  }

  /**
   * Un membre signe le règlement qu'il a sous les yeux ([termsHash]). Si le règlement a changé
   * entre-temps, la signature est refusée : il doit relire. Signer deux fois le même règlement
   * ne fait rien de plus. La signature entre dans le journal du groupe, visible de tous.
   */
  async sign(actor: UserActor, groupId: string, signedHash: string) {
    return this.db.transaction(actor, async (q) => {
      const membership = await activeMembership(q, actor.id, groupId);
      if (!membership) throw new NotFoundException('Groupe introuvable.');
      const { rows } = await q.query<{ status: string; payout_mode: string }>(
        'SELECT status, payout_mode FROM groups WHERE id = $1 FOR UPDATE',
        [groupId],
      );
      if (rows[0].status !== 'draft') throw new ConflictException('Le groupe a déjà démarré : le règlement est figé.');
      await requirePhoto(q, actor.id);
      await requireAccount(q, groupId);
      const terms = await termsState(q, groupId);
      if (!terms.ready) {
        throw new ConflictException("Le règlement n'est pas encore complet : le président doit fixer l'ordre des tours.");
      }
      if (signedHash !== terms.hash) {
        throw new ConflictException('Le règlement a changé depuis que vous l\'avez ouvert : relisez-le avant de signer.');
      }
      const inserted = await q.query(
        `INSERT INTO group_terms_signatures (group_id, membership_id, terms_hash, device_id)
         VALUES ($1, $2, $3, $4) ON CONFLICT (group_id, membership_id, terms_hash) DO NOTHING`,
        [groupId, membership.id, terms.hash, actor.deviceId ?? null],
      );
      if (inserted.rowCount === 1) {
        await appendAudit(q, {
          groupId,
          actor,
          action: 'group.terms_signed',
          payload: { membership_id: membership.id, terms_hash: terms.hash, version: termsVersion(rows[0].payout_mode) },
        });
      }
      return termsState(q, groupId);
    });
  }

  /**
   * Relance une tontine terminée : mêmes règles, mêmes membres (ou ceux choisis), même ordre de
   * réception, nouvelle date. Rien de l'ancien cycle n'est copié (ni paiements, ni reçus), et chacun
   * doit signer de nouveau : être repris ne vaut pas accord (spec/relance.md).
   */
  async relaunch(actor: UserActor, groupId: string, input: { startDate: string; membershipIds?: string[] }) {
    return this.db
      .transaction(actor, async (q) => {
        const me = await activeMembership(q, actor.id, groupId);
        if (!me) throw new NotFoundException('Groupe introuvable.');
        if (me.role !== 'president') throw new ForbiddenException('Seul le président peut relancer la tontine.');
        const old = await q.query<{ status: string }>('SELECT status FROM groups WHERE id = $1 FOR UPDATE', [groupId]);
        if (old.rows[0].status !== 'closed') {
          throw new ConflictException("La tontine n'est pas terminée : elle ne peut pas encore être relancée.");
        }
        const active = await this.activeIds(q, groupId);
        const kept = [...new Set((input.membershipIds ?? active).map((id) => id.toLowerCase()))];
        if (kept.some((id) => !active.includes(id)) || !kept.includes(me.id)) {
          throw new BadRequestException('Choisissez parmi les membres de la tontine, président compris.');
        }
        if (kept.length < 2) throw new ConflictException('Il faut au moins 2 membres pour relancer.');

        const { rows } = await q.query<GroupRow>(
          `INSERT INTO groups AS g (name, type, category, currency, contribution_amount_minor, frequency, payout_mode,
                                    start_date, max_members, created_by, payday, payday_shift, president_fee_bps,
                                    turn_order_mode, previous_group_id)
           SELECT name, type, category, currency, contribution_amount_minor, frequency, payout_mode,
                  $2::date, max_members, $3, payday, payday_shift, president_fee_bps, 'chosen', id
           FROM groups WHERE id = $1
           RETURNING ${GROUP_COLUMNS}`,
          [groupId, input.startDate, actor.id],
        );
        const next = rows[0];
        // Ordre du cycle terminé, échanges compris, resserré si des membres ne continuent pas
        await q.query(
          `INSERT INTO memberships (group_id, user_id, role, status, turn_order, rules_accepted_at)
           SELECT $2, m.user_id, m.role, 'active',
                  row_number() OVER (ORDER BY c.cycle_number NULLS LAST, m.joined_at, m.id),
                  CASE WHEN m.user_id = $3 THEN now() END
           FROM memberships m LEFT JOIN cycles c ON c.beneficiary_membership_id = m.id
           WHERE m.group_id = $1 AND m.id = ANY($4::uuid[])`,
          [groupId, next.id, actor.id, kept],
        );
        await appendAudit(q, {
          groupId: next.id,
          actor,
          action: 'group.relaunched',
          payload: { previous_group_id: groupId, members: kept.length },
        });
        return { ...toGroup(next), myRole: 'president', memberCount: kept.length };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_groups_previous')) {
          throw new ConflictException('Cette tontine a déjà été relancée.');
        }
        throw e;
      });
  }

  /**
   * Un membre se retire avant le démarrage : sans cela, un seul refus de signer bloquerait le groupe.
   * L'ordre des tours est effacé, le président le fixe de nouveau.
   */
  async leave(actor: UserActor, groupId: string) {
    return this.db.transaction(actor, async (q) => {
      const me = await activeMembership(q, actor.id, groupId);
      if (!me) throw new NotFoundException('Groupe introuvable.');
      if (me.role === 'president') throw new ForbiddenException('Le président ne peut pas quitter sa tontine.');
      const { rows } = await q.query<{ status: string }>('SELECT status FROM groups WHERE id = $1 FOR UPDATE', [groupId]);
      if (rows[0].status !== 'draft') {
        throw new ConflictException('La tontine a démarré : on ne peut plus la quitter.');
      }
      await q.query('UPDATE memberships SET turn_order = NULL WHERE group_id = $1 AND turn_order IS NOT NULL', [groupId]);
      await q.query(`UPDATE memberships SET status = 'left' WHERE id = $1`, [me.id]);
      return { left: true };
    });
  }

  private async lockDraftAsPresident(q: Queryable, userId: string, groupId: string) {
    const membership = await activeMembership(q, userId, groupId);
    if (!membership) throw new NotFoundException('Groupe introuvable.');
    if (membership.role !== 'president') {
      throw new ForbiddenException('Seul le président peut préparer et démarrer le groupe.');
    }
    const { rows } = await q.query<{ status: string }>(
      'SELECT status FROM groups WHERE id = $1 FOR UPDATE',
      [groupId],
    );
    if (rows[0].status !== 'draft') {
      throw new ConflictException('Le groupe a déjà démarré : ses règles et son ordre sont figés.');
    }
  }

  private async activeIds(q: Queryable, groupId: string): Promise<string[]> {
    const { rows } = await q.query<{ id: string }>(
      `SELECT id FROM memberships WHERE group_id = $1 AND status = 'active'`,
      [groupId],
    );
    return rows.map((r) => r.id);
  }

  private async applyOrder(q: Queryable, groupId: string, orderedIds: string[]) {
    // D'abord tout vider : l'unicité (group_id, turn_order) est vérifiée ligne par ligne
    await q.query(
      'UPDATE memberships SET turn_order = NULL WHERE group_id = $1 AND turn_order IS NOT NULL',
      [groupId],
    );
    await q.query(
      `UPDATE memberships m SET turn_order = o.position
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position)
       WHERE m.id = o.id AND m.group_id = $1`,
      [groupId, orderedIds],
    );
  }

  private async orderView(q: Queryable, groupId: string) {
    const { rows } = await q.query<{ turn_order: number; membership_id: string; full_name: string }>(
      `SELECT m.turn_order, m.id AS membership_id, u.full_name
       FROM memberships m JOIN users u ON u.id = m.user_id
       WHERE m.group_id = $1 AND m.status = 'active'
       ORDER BY m.turn_order`,
      [groupId],
    );
    return rows.map((r) => ({ turn: r.turn_order, membershipId: r.membership_id, fullName: r.full_name }));
  }
}
