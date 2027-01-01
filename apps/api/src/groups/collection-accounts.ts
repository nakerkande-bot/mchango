import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Queryable } from '../infra/database.js';

/** Numéros Mobile Money du président, quand c'est lui qui collecte (spec/president-collecteur.md). */
export type CollectionOperator = 'mpesa' | 'airtel' | 'orange' | 'other';

export interface CollectionAccountInput {
  operator: CollectionOperator;
  /** Au format international (+243…). */
  phone: string;
  /** Nom inscrit sur le compte : le membre le compare à ce que son téléphone affiche. */
  holderName: string;
}

/** Numéros en service, dans un ordre fixe : le règlement signé en dépend. */
export async function activeAccounts(q: Queryable, groupId: string): Promise<(CollectionAccountInput & { id: string })[]> {
  const { rows } = await q.query<CollectionAccountInput & { id: string }>(
    `SELECT id, operator, phone, holder_name AS "holderName" FROM collection_accounts
     WHERE group_id = $1 AND status = 'active' ORDER BY operator, phone`,
    [groupId],
  );
  return rows;
}

/** Le président collecte : pas de signature ni de démarrage sans son numéro (une relance repart sans). */
export async function requireAccount(q: Queryable, groupId: string): Promise<void> {
  const { rows } = await q.query<{ payout_mode: string }>('SELECT payout_mode FROM groups WHERE id = $1', [groupId]);
  if (rows[0].payout_mode === 'president' && (await activeAccounts(q, groupId)).length === 0) {
    throw new ConflictException('Le président doit donner son numéro de collecte avant de continuer.');
  }
}

/** Façon de payer et numéros vont ensemble ; rend les numéros à écrire, ou null s'ils ne changent pas. */
export function accountsToWrite(
  payoutMode: string,
  accounts: CollectionAccountInput[] | undefined,
  hasAccounts: boolean,
): CollectionAccountInput[] | null {
  if (payoutMode !== 'president') {
    if (accounts) throw new BadRequestException('Les numéros de collecte ne servent que si le président collecte.');
    return hasAccounts ? [] : null;
  }
  if (!accounts && !hasAccounts) {
    throw new BadRequestException('Donnez au moins un numéro Mobile Money où les membres paieront.');
  }
  return accounts ?? null;
}

/** Remplace les numéros pendant la préparation. La base refuse après le démarrage. */
export async function writeAccounts(q: Queryable, groupId: string, accounts: CollectionAccountInput[]): Promise<void> {
  const same = (a: CollectionAccountInput, b: CollectionAccountInput) =>
    a.operator === b.operator && a.phone === b.phone && a.holderName === b.holderName;
  const current = await activeAccounts(q, groupId);
  const gone = current.filter((c) => !accounts.some((a) => same(a, c)));
  await q.query(`UPDATE collection_accounts SET status = 'removed', retired_at = now() WHERE id = ANY($1::uuid[])`, [
    gone.map((c) => c.id),
  ]);
  for (const a of accounts.filter((x) => !current.some((c) => same(x, c)))) {
    await q.query('INSERT INTO collection_accounts (group_id, operator, phone, holder_name) VALUES ($1, $2, $3, $4)', [
      groupId,
      a.operator,
      a.phone,
      a.holderName,
    ]);
  }
}

/** Avant de rejoindre : opérateur et numéro masqué seulement, car un code d'invitation peut circuler. */
export async function maskedAccounts(q: Queryable, groupId: string) {
  const { rows } = await q.query<{ operator: CollectionOperator; phone: string }>(
    `SELECT operator, mask_phone(phone) AS phone FROM collection_accounts
     WHERE group_id = $1 AND status = 'active' ORDER BY operator, phone`,
    [groupId],
  );
  return rows;
}

/** Ce qu'un membre voit des numéros : en service, perdus (masqués), et le nouveau qui attend des accords. */
export async function collectionView(q: Queryable, groupId: string, membershipId: string) {
  const accounts = await q.query<CollectionAccountInput & { id: string; acceptedByMe: boolean | null }>(
    `SELECT a.id, a.operator, a.phone, a.holder_name AS "holderName",
            -- Numéro de remplacement : ai-je donné mon accord ? null pour un numéro du règlement signé
            CASE WHEN a.proposal_id IS NOT NULL THEN coalesce(
              (SELECT v.accepted FROM collection_account_votes v
               WHERE v.proposal_id = a.proposal_id AND v.membership_id = $2), false) END AS "acceptedByMe"
     FROM collection_accounts a
     -- Compte du président bloqué par l'équipe : ses numéros disparaissent
     JOIN memberships p ON p.group_id = a.group_id AND p.role = 'president' AND p.status = 'active'
     JOIN users u ON u.id = p.user_id AND NOT u.is_blocked
     WHERE a.group_id = $1 AND a.status = 'active' ORDER BY a.operator, a.phone`,
    [groupId, membershipId],
  );
  const lost = await q.query<{ operator: CollectionOperator; phone: string; lostAt: Date }>(
    `SELECT operator, mask_phone(phone) AS phone, retired_at AS "lostAt" FROM collection_accounts
     WHERE group_id = $1 AND status = 'lost' ORDER BY retired_at`,
    [groupId],
  );
  const pending = await q.query<{ id: string }>(
    `SELECT id FROM collection_account_proposals WHERE group_id = $1 AND status = 'pending'`,
    [groupId],
  );
  const replaced = await q.query<{ missing: number }>(
    `SELECT (count(*) FILTER (WHERE status = 'lost') - count(*) FILTER (WHERE proposal_id IS NOT NULL))::int AS missing
     FROM collection_accounts WHERE group_id = $1`,
    [groupId],
  );
  return {
    // Numéros perdus et pas encore remplacés : le président peut en proposer autant
    collectionNumbersMissing: replaced.rows[0].missing,
    collectionAccounts: accounts.rows,
    lostCollectionAccounts: lost.rows.map((l) => ({ ...l, lostAt: l.lostAt.toISOString() })),
    collectionProposal: pending.rows[0] ? await proposalView(q, pending.rows[0].id, membershipId) : null,
  };
}

/** Une proposition de numéro et où en sont les accords des autres membres (le président ne vote pas). */
export async function proposalView(q: Queryable, proposalId: string, membershipId: string) {
  const { rows } = await q.query<
    CollectionAccountInput & {
      id: string;
      status: 'pending' | 'accepted' | 'cancelled';
      createdAt: Date;
      others: number;
      accepted: number;
      refused: number;
      mine: boolean | null;
    }
  >(
    `SELECT p.id, p.operator, p.phone, p.holder_name AS "holderName", p.status, p.created_at AS "createdAt",
            count(m.id)::int AS others,
            count(*) FILTER (WHERE v.accepted)::int AS accepted,
            count(*) FILTER (WHERE NOT v.accepted)::int AS refused,
            bool_or(v.accepted) FILTER (WHERE v.membership_id = $2) AS mine
     FROM collection_account_proposals p
     JOIN memberships m ON m.group_id = p.group_id AND m.status = 'active' AND m.role <> 'president'
     LEFT JOIN collection_account_votes v ON v.proposal_id = p.id AND v.membership_id = m.id
     WHERE p.id = $1 GROUP BY p.id`,
    [proposalId, membershipId],
  );
  const { others, mine, createdAt, ...p } = rows[0];
  return {
    ...p,
    createdAt: createdAt.toISOString(),
    // Plus de la moitié des autres membres : 3 sur 4, 2 sur 3
    needed: Math.floor(others / 2) + 1,
    voters: others,
    myDecision: mine === null ? null : mine ? ('accept' as const) : ('refuse' as const),
  };
}
