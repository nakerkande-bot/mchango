import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { ActiveMembership } from '../groups/membership.js';
import type { Queryable } from '../infra/database.js';

/**
 * Espèces (spec/cycles.md) : elles se paient chez le président, qui est alors le témoin.
 * S'il est lui-même payeur ou receveur, un autre membre désigné par le payeur a vu la remise.
 */
export async function cashWitness(
  q: Queryable,
  groupId: string,
  payerId: string,
  receiverId: string,
  asked: string | undefined,
): Promise<string> {
  const { rows } = await q.query<{ id: string; role: string }>(
    `SELECT id, role::text AS role FROM memberships WHERE group_id = $1 AND status = 'active'`,
    [groupId],
  );
  const others = rows.filter((m) => m.id !== payerId && m.id !== receiverId);
  const president = others.find((m) => m.role === 'president');
  const wanted = asked?.toLowerCase();
  if (president) {
    if (wanted && wanted !== president.id) {
      throw new BadRequestException('Un paiement en espèces se fait chez le président : lui seul en est le témoin.');
    }
    return president.id;
  }
  if (!wanted) throw new BadRequestException('Pour un paiement en espèces, désignez un témoin du groupe.');
  if (!others.some((m) => m.id === wanted)) {
    throw new BadRequestException(
      rows.find((m) => m.id === receiverId)?.role === 'president'
        ? 'Le témoin doit être un autre membre du groupe, ni vous ni le président qui reçoit.'
        : 'Le témoin doit être un autre membre du groupe, ni vous ni le bénéficiaire.',
    );
  }
  return wanted;
}

/** Le président marque les espèces qu'un membre a payées chez lui. Personne d'autre ne marque pour un autre. */
export async function payerMarkedByPresident(
  q: Queryable,
  groupId: string,
  me: ActiveMembership,
  payerId: string,
  beneficiaryId: string,
  receiverId: string,
  method: string,
): Promise<ActiveMembership> {
  if (me.role !== 'president') throw new ForbiddenException("Seul le président marque le paiement d'un autre membre.");
  if (method !== 'cash') throw new BadRequestException('Le président marque seulement les paiements en espèces.');
  // Sinon une seule personne marquerait le paiement et dirait l'avoir reçu
  if (me.id === beneficiaryId) {
    throw new ForbiddenException("C'est votre tour de recevoir : le membre marque lui-même son paiement.");
  }
  if (me.id === receiverId) {
    throw new ForbiddenException("Vous recevez l'argent de cette tontine : le membre marque lui-même son paiement.");
  }
  const { rows } = await q.query<ActiveMembership>(
    `SELECT id, role FROM memberships WHERE id = $1 AND group_id = $2 AND status = 'active'`,
    [payerId, groupId],
  );
  if (!rows[0]) throw new BadRequestException("Ce membre n'est pas dans la tontine.");
  if (rows[0].id === beneficiaryId) throw new BadRequestException('Le bénéficiaire du tour ne cotise pas pour lui-même.');
  return rows[0];
}
