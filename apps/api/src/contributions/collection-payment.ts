import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Queryable } from '../infra/database.js';
import type { PayMethod } from './contribution.js';

/**
 * Numéro du président sur lequel un membre dit avoir payé (spec/president-collecteur.md).
 * null : paiement direct au bénéficiaire, ou espèces.
 */
export async function collectionAccountFor(
  q: Queryable,
  groupId: string,
  payoutMode: string,
  method: PayMethod,
  asked: string | undefined,
): Promise<string | null> {
  if (payoutMode !== 'president' || method === 'cash') {
    if (asked) throw new BadRequestException('Le numéro de collecte ne concerne que les paiements Mobile Money au président.');
    return null;
  }
  if (!asked) throw new BadRequestException('Indiquez sur quel numéro du président vous avez payé.');
  const { rows } = await q.query<{ operator: string; status: string; blocked: boolean }>(
    `SELECT a.operator, a.status, coalesce(u.is_blocked, true) AS blocked
     FROM collection_accounts a
     LEFT JOIN memberships p ON p.group_id = a.group_id AND p.role = 'president' AND p.status = 'active'
     LEFT JOIN users u ON u.id = p.user_id
     WHERE a.id = $1 AND a.group_id = $2`,
    [asked, groupId],
  );
  const a = rows[0];
  if (!a) throw new BadRequestException("Ce numéro n'est pas celui de cette tontine.");
  if (a.status !== 'active') throw new ConflictException('Ce numéro ne sert plus : ne payez pas dessus.');
  if (a.blocked) throw new ConflictException('Le compte du président est bloqué : ne payez pas sur ses numéros.');
  if (a.operator !== method) throw new BadRequestException("Le moyen de paiement doit être l'opérateur du numéro choisi.");
  return asked;
}
