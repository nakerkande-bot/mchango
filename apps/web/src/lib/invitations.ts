/** Achat proposé à un groupe par l'un de ses membres. */
export interface Proposal {
  offerId: string;
  title: string;
  status: string;
  endsAt: string;
  proposedByName: string;
  proposedByMe: boolean;
  confirmedMembers: number;
}

/**
 * Achats ouverts proposés à mes groupes, sans ceux que j'ai proposés moi-même ou déjà réservés. Au plus 3, les plus
 * proches de leur fin d'abord : l'accueil montre ce qui presse, pas un catalogue (comme le mobile).
 */
export function pickInvitations(groups: { name: string; proposals: Proposal[] }[], orders: { offerId: string; status: string }[]) {
  const seen = new Set(orders.filter((o) => o.status !== "cancelled" && o.status !== "expired").map((o) => o.offerId));
  return groups
    .flatMap((g) => g.proposals.map((p) => ({ ...p, groupName: g.name })))
    .filter((p) => p.status === "open" && !p.proposedByMe && !seen.has(p.offerId) && seen.add(p.offerId))
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt))
    .slice(0, 3);
}
