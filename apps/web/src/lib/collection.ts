// Le ou les numéros du président, quand c'est lui qui collecte (spec/president-collecteur.md).
// Le serveur revérifie tout : ici, on dit au président quoi corriger, à côté de sa saisie.

export interface NumberDraft {
  operator: string;
  phone: string;
  holderName: string;
}

export const OPERATORS = ["mpesa", "airtel", "orange", "other"] as const;

export const emptyNumber = (used: NumberDraft[] = []): NumberDraft => ({
  operator: OPERATORS.find((o) => !used.some((u) => u.operator === o))!,
  phone: "",
  holderName: "",
});

/** « 0990000001 », « 243 99… » → « +243990000001 », comme le serveur ; null si ce n'est pas un mobile valide. */
export function normalizePhone(input: string): string | null {
  const found = /^(?:\+243|00243|243|0)?([89]\d{8})$/.exec(input.replace(/[\s.\-()]/g, ""));
  return found && `+243${found[1]}`;
}

export type NumberProblem = "phone" | "holder" | "sameOperator" | "samePhone";

/** La première chose à corriger, ou null si tout est bon. */
export function numberProblem(numbers: NumberDraft[]): NumberProblem | null {
  const phones = numbers.map((n) => normalizePhone(n.phone));
  if (phones.includes(null)) return "phone";
  if (numbers.some((n) => n.holderName.trim().length < 2)) return "holder";
  if (new Set(numbers.map((n) => n.operator)).size < numbers.length) return "sameOperator";
  if (new Set(phones).size < phones.length) return "samePhone";
  return null;
}

/** Délai laissé au président pour répondre à « J'ai payé », comme le serveur. */
const REPORT_AFTER_MS = 48 * 3_600_000;

/** Le payeur peut signaler : le président n'a pas répondu depuis 48 h. */
export const canReport = (declaredAt: string, now = Date.now()) => now - Date.parse(declaredAt) >= REPORT_AFTER_MS;

/**
 * Le numéro du président payé, d'après le SMS collé : celui que la personne a choisi, sinon le seul
 * du même opérateur, sinon le seul qui existe. undefined : c'est à elle de le dire.
 */
export function accountPaid<A extends { id: string; operator: string }>(accounts: A[], chosen: string, operator: string | null): A | undefined {
  const same = accounts.filter((a) => a.operator === operator);
  return accounts.find((a) => a.id === chosen) ?? (same.length === 1 ? same[0] : accounts.length === 1 ? accounts[0] : undefined);
}

export type RemittanceStatus = "waiting" | "ready" | "late" | "declared" | "disputed" | "confirmed";

/** Où en est la remise du président : ce qu'il a déclaré, sinon ce qu'on attend de lui. */
export const remittanceStatus = (r: { ready: boolean; late: boolean; payment: { status: "declared" | "disputed" | "confirmed" } | null }): RemittanceStatus =>
  r.payment?.status ?? (r.late ? "late" : r.ready ? "ready" : "waiting");

/** Ce qu'on envoie au serveur : des numéros seulement si le président collecte. */
export const payoutBody = (mode: string, numbers: NumberDraft[]) =>
  mode === "president"
    ? { payoutMode: mode, collectionAccounts: numbers.map((n) => ({ operator: n.operator, phone: normalizePhone(n.phone), holderName: n.holderName.trim() })) }
    : { payoutMode: mode };
