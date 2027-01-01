export type PayMethod = 'mpesa' | 'airtel' | 'orange' | 'cash' | 'other';

/** Une cotisation telle que la base la rend. */
export interface ContributionRow {
  id: string;
  cycle_id: string;
  group_id: string;
  payer_membership_id: string;
  receiver_membership_id: string;
  witness_membership_id: string | null;
  collection_account_id: string | null;
  amount_minor: string;
  method: PayMethod;
  tx_reference: string | null;
  status: 'declared' | 'confirmed' | 'disputed' | 'rejected';
  is_late: boolean;
  offline_id: string;
  declared_at: Date;
}

export const CONTRIBUTION_COLUMNS = `id, cycle_id, group_id, payer_membership_id, receiver_membership_id,
  witness_membership_id, collection_account_id, amount_minor, method, tx_reference, status, is_late, offline_id, declared_at`;

/** La même, telle que l'API la rend. */
export function toContribution(row: ContributionRow) {
  return {
    id: row.id,
    payerMembershipId: row.payer_membership_id,
    receiverMembershipId: row.receiver_membership_id,
    witnessMembershipId: row.witness_membership_id,
    // Numéro du président sur lequel le membre a payé (null : espèces, ou paiement direct)
    collectionAccountId: row.collection_account_id,
    amountMinor: Number(row.amount_minor),
    method: row.method,
    txReference: row.tx_reference,
    status: row.status,
    isLate: row.is_late,
    offlineId: row.offline_id,
    declaredAt: row.declared_at.toISOString(),
  };
}
