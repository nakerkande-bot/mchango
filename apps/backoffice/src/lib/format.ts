export function amount(minor: number, currency: string): string {
  const group = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return currency === "USD"
    ? `${group(Math.floor(minor / 100))},${String(minor % 100).padStart(2, "0")} $`
    : `${group(minor)} FC`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Lubumbashi",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function date(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export const roleLabels: Record<string, string> = {
  super_admin: "Super administrateur",
  support: "Support",
  compliance: "Conformité",
  finance: "Finance",
  read_only: "Lecture seule",
  commerce: "Commerce",
};

export const groupStatus: Record<string, string> = {
  draft: "En préparation",
  active: "En cours",
  suspended: "Suspendue",
  closed: "Terminée",
  deleted: "Supprimée",
};

/** Catégories de tontine, du plus simple au plus évolué (spec/categories.md). */
export const groupCategory: Record<string, string> = {
  community: "Communautaire",
  organization: "Organisation",
  workers: "Travailleurs",
  religion: "Religion",
};

/** Couleur de la pastille de statut d'une tontine. */
export const statusBadge = (s: string) =>
  s === "active" ? "badge-ok" : s === "suspended" ? "badge-danger" : s === "draft" ? "badge-warn" : "";

export const cycleStatus: Record<string, string> = {
  upcoming: "À venir",
  open: "En cours",
  completed: "Terminé",
  cancelled: "Annulé",
};

export const disputeStatus: Record<string, string> = {
  open: "Ouvert",
  resolved_confirmed: "Clos : confirmé",
  resolved_rejected: "Clos : rejeté",
  withdrawn: "Retiré",
};

export const smsTemplate: Record<string, string> = {
  member_removed: "Retrait d'une tontine",
  group_deleted: "Tontine supprimée",
  contribution_reminder: "Rappel de cotisation",
};

export const smsStatus: Record<string, string> = {
  queued: "En attente",
  sent: "Envoyé",
  failed: "Échec",
};

export const memberRole: Record<string, string> = {
  president: "Président(e)",
  treasurer: "Trésorier(e)",
  member: "Membre",
};

export const methodLabels: Record<string, string> = {
  mpesa: "M-Pesa",
  airtel: "Airtel Money",
  orange: "Orange Money",
  cash: "Espèces",
  other: "Autre",
};

export const frequencyLabels: Record<string, string> = {
  daily: "Quotidienne",
  weekly: "Hebdomadaire",
  monthly: "Mensuelle",
};

/** Commerce : statuts des boutiques, offres, commandes et factures. */
export const merchantStatus: Record<string, string> = { pending: "À activer", active: "Active", suspended: "Suspendue" };
export const merchantBadge = (s: string) => (s === "active" ? "badge-ok" : s === "suspended" ? "badge-danger" : "badge-warn");

export const offerStatus: Record<string, string> = {
  draft: "Brouillon",
  open: "Ouverte",
  closed: "Clôturée",
  cancelled: "Annulée",
  fulfilled: "Terminée",
};
export const offerBadge = (s: string) => (s === "open" ? "badge-ok" : s === "cancelled" ? "badge-danger" : s === "draft" ? "badge-warn" : "");

export const orderStatus: Record<string, string> = {
  reserved: "Réservée",
  ready: "À payer et retirer",
  paid: "Payée, à retirer",
  picked_up: "Retirée",
  cancelled: "Annulée",
  expired: "Non retirée",
};
export const orderBadge = (s: string) => (s === "picked_up" ? "badge-ok" : s === "expired" ? "badge-danger" : s === "cancelled" ? "" : "badge-warn");

export const invoiceStatus: Record<string, string> = { issued: "À régler", paid: "Réglée", void: "Annulée" };
export const invoiceBadge = (s: string) => (s === "paid" ? "badge-ok" : s === "void" ? "" : "badge-warn");

/** 300 → « 3 % », 250 → « 2,5 % ». */
export const percent = (bps: number) => `${(bps / 100).toString().replace(".", ",")} %`;

/** « 2026-10 » → « octobre 2026 ». */
export function monthLabel(period: string): string {
  const [y, m] = period.slice(0, 7).split("-");
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(y), Number(m) - 1, 1)));
}
