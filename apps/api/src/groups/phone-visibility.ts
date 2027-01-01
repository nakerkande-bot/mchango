import type { Queryable } from '../infra/database.js';
import type { ActiveMembership } from './membership.js';

/**
 * Quels numéros de membres cette personne peut voir. En paiement direct : tous ceux de la tontine.
 * Quand le président collecte : le sien ; et, pour le président, celui du bénéficiaire du tour en
 * cours, à qui il remet la somme. Les autres ne quittent pas le serveur (spec/president-collecteur.md).
 */
export async function visiblePhones(q: Queryable, groupId: string, payoutMode: string, me: ActiveMembership) {
  if (payoutMode !== 'president') return (_membershipId: string, phone: string): string | null => phone;
  const visible = new Set([me.id]);
  if (me.role === 'president') {
    const { rows } = await q.query<{ id: string }>(
      `SELECT beneficiary_membership_id AS id FROM cycles WHERE group_id = $1 AND status = 'open'`,
      [groupId],
    );
    for (const r of rows) visible.add(r.id);
  }
  return (membershipId: string, phone: string): string | null => (visible.has(membershipId) ? phone : null);
}
