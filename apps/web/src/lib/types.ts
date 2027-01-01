export interface Member {
  membershipId: string;
  userId: string;
  fullName: string;
  /** null : caché par le serveur, quand le président collecte. */
  phone: string | null;
  role: string;
  turnOrder: number | null;
  photo?: string | null;
}

export interface Terms {
  hash: string;
  ready: boolean;
  signedBy: string[];
  allSigned: boolean;
}

/** Numéro Mobile Money du président, où les membres paient quand c'est lui qui collecte. */
export interface CollectionAccount {
  id: string;
  operator: string;
  phone: string;
  holderName: string;
  /** false : numéro de remplacement que je n'ai pas accepté. null : numéro d'origine. */
  acceptedByMe?: boolean | null;
}

/** Nouveau numéro proposé par le président, en attente d'accords. */
export interface CollectionProposal {
  id: string;
  operator: string;
  phone: string;
  holderName: string;
  accepted: number;
  needed: number;
  myDecision: "accept" | "refuse" | null;
}

export interface Group {
  id: string;
  name: string;
  currency: string;
  contributionAmountMinor: number;
  frequency: string;
  startDate: string;
  status: string;
  maxMembers: number;
  myRole: string;
  memberCount: number;
  presidentFeeBps: number;
  /** À qui les membres paient : `direct_to_beneficiary` ou `president`. */
  payoutMode: string;
  collectionAccounts: CollectionAccount[];
  /** Absents d'une réponse de création ou de modification. Numéros perdus : masqués. */
  lostCollectionAccounts?: { operator: string; phone: string; lostAt: string }[];
  collectionNumbersMissing?: number;
  collectionProposal?: CollectionProposal | null;
  category: string;
  payday: number | null;
  paydayShift: string | null;
  relaunched?: boolean;
  nextGroupId?: string | null;
  /** Le président peut encore supprimer sa tontine : aucun paiement déclaré. */
  canDelete?: boolean;
  members: Member[];
  terms: Terms | null;
}

export interface Preview extends Omit<Group, "id" | "myRole" | "members" | "terms" | "collectionAccounts"> {
  presidentName: string | null;
  /** Seulement si le président collecte ; numéros masqués. */
  collectionAccounts?: Pick<CollectionAccount, "operator" | "phone">[];
  firstDueDate: string;
  lastDueDate: string;
}

export interface Cycle {
  cycleNumber: number;
  dueDate: string;
  status: string;
  beneficiary: { membershipId: string; fullName: string; goal?: { kind: string; label: string } | null };
  declaredCount: number;
  confirmedCount: number;
  expectedCount: number;
}

export interface Contribution {
  id: string;
  witnessMembershipId: string | null;
  method: string;
  txReference: string | null;
  status: string;
  isLate: boolean;
  declaredAt: string;
  risk?: { level: string; reasons: string[] } | null;
}

export interface PaymentToConfirm {
  contributionId: string;
  cycleNumber: number;
  /** Le tour a commencé : avant, le bénéficiaire ne peut pas encore dire « J'ai reçu ». */
  started: boolean;
  payer: { membershipId: string; fullName: string };
  receiver: { membershipId: string; fullName: string };
  amountMinor: number;
  method: string;
  txReference: string | null;
  status: string;
  myAction: "confirm" | "witness" | "validate" | null;
  waitingFor: string[];
}

/** Un paiement qui attend ma réponse, dans l'une de mes tontines. */
export interface PaymentToVerify extends Omit<PaymentToConfirm, "waitingFor" | "payer"> {
  /** `presidentFee` : la part du président, qu'il confirme avoir reçue. `remittance` : la somme que le président qui collecte m'a remise. */
  kind: "contribution" | "presidentFee" | "remittance";
  groupId: string;
  groupName: string;
  currency: string;
  payer: { membershipId: string; fullName: string; photo: string | null };
}

/** La somme que le président qui collecte remet à la personne dont c'est le tour (spec/president-collecteur.md). */
export interface Remittance {
  presidentMembershipId: string;
  amountMinor: number;
  /** Tous les paiements sont confirmés et le tour a commencé. */
  ready: boolean;
  readySince: string | null;
  late: boolean;
  payment: {
    id: string;
    method: string;
    txReference: string | null;
    status: "declared" | "disputed" | "confirmed";
    note: string | null;
    declaredAt: string;
    decidedAt: string | null;
  } | null;
}

export interface CycleDetail {
  myMembershipId: string;
  cycleNumber: number;
  dueDate: string;
  status: string;
  beneficiaryMembershipId: string;
  /** Celui que les membres paient : le bénéficiaire, ou le président s'il collecte. */
  receiverMembershipId: string;
  /** null : paiement direct, ou tour du président. */
  remittance: Remittance | null;
  presidentFee: {
    amountMinor: number;
    presidentMembershipId: string;
    payment: { id: string; status: string; method: string; txReference: string | null } | null;
  } | null;
  payers: {
    membershipId: string;
    fullName: string;
    status: string;
    contribution: Contribution | null;
    decisions: { membershipId: string; decision: string }[];
    /** Le bénéficiaire a confirmé ; le président doit encore valider. */
    awaitingPresident?: boolean;
  }[];
}

/** Score de 0 à 100, ou null : pas assez de cotisations pour noter (spec/scores.md). */
export interface Score {
  score: number | null;
  level: "excellent" | "good" | "fair" | "low" | null;
}

export interface GroupScores {
  tontine: Score;
  /** Travailleurs : le score des collègues n'est vu que du président. */
  privateScores: boolean;
  members: (Score & { membershipId: string })[];
  mine: { onTime: number; late: number; missed: number; rejected: number };
}

/** Une autre tontine : ce que l'on a le droit d'en voir (spec/reseau.md). */
export interface OtherTontine extends Score {
  name: string;
  memberCount: number;
}

export interface Network extends Score {
  credible: boolean;
  minScore: number;
  visible: boolean;
  /** Nom et numéro : entre présidents connectés seulement. */
  connected: (OtherTontine & { linkId: string; president: { fullName: string; phone: string } | null; freeSeats: number | null })[];
  incoming: (OtherTontine & { linkId: string })[];
  outgoing: (OtherTontine & { linkId: string })[];
  offers: { id: string; offerId: string; title: string; tontine: string; endsAt: string }[];
  recommendations: (Score & { id: string; fullName: string; tontine: string })[];
  sentRecommendations: { id: string; fullName: string; tontine: string; status: "pending" | "joined" | "declined" }[];
}

export interface MyRecommendation {
  id: string;
  status: "proposed" | "agreed" | "approved";
  tontine: string;
  fromTontine: string;
  recommendedBy: string;
  presidentName: string;
  currency: string;
  contributionAmountMinor: number;
  frequency: string;
  startDate: string;
  presidentFeeBps: number;
  memberCount: number;
  maxMembers: number;
}

/** La prochaine chose à faire : payer quelqu'un, ou recevoir. */
export interface CarnetStep {
  kind: "pay" | "receive";
  groupId: string;
  groupName: string;
  cycleNumber: number;
  dueDate: string;
  amountMinor: number;
  currency: string;
  counterpart: string | null;
  counterpartPhoto: string | null;
  late: boolean;
}

export interface CarnetGroup {
  groupId: string;
  name: string;
  status: string;
  currency: string;
  myTurn: { cycleNumber: number; dueDate: string; status: string } | null;
  /** Le tour en cours, s'il y en a un. */
  openTurn: { cycleNumber: number; confirmedCount: number; expectedCount: number } | null;
  paidCount: number;
  paidMinor: number;
  receivedCount: number;
  receivedMinor: number;
  pendingCount: number;
  goal: { label: string; progressPercent: number; reached: boolean } | null;
}

export interface Carnet {
  totals: { currency: string; paidMinor: number; receivedMinor: number }[];
  upcoming: CarnetStep[];
  groups: CarnetGroup[];
}
