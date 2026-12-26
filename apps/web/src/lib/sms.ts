// Lecture d'un SMS mobile money, reprise de apps/mobile/lib/sms/operator_sms.dart. Tout reste dans le
// navigateur : seuls l'ID et le montant servent, le texte n'est ni envoyé ni gardé.
const AIRTEL = /\b(?:Trans\s*ID|TID)\s*:\s*([A-Z]{2}\d{6}\.\d{4}\.[A-Z]\d{4,})/i;
const REFERENCE = /R[ée]f[ée]rence\s+de\s+la\s+transaction\s*:\s*([A-Z0-9]{6,20})/i;
const GENERIC = /\b(?:Trans(?:action)?\s*ID|ID|R[ée]f\.?)\s*[:.]?\s*([A-Z0-9][A-Z0-9.]{5,24}[A-Z0-9])/i;

const CURRENCY = "(USD|CDF|FC|\\$)";
const NUMBER = "(\\d[\\d \\u00a0\\u202f]*(?:[.,]\\d+)?)";
const LABELLED = new RegExp(`Montant\\s*:?\\s*${NUMBER}\\s*${CURRENCY}`, "i");
const CURRENCY_FIRST = new RegExp(`(?:^|[^A-Z])${CURRENCY}\\s*${NUMBER}`, "i");
const AMOUNT_FIRST = new RegExp(`${NUMBER}\\s*${CURRENCY}`, "i");

/** Montant de l'opération en unités mineures : « Montant: 20,00 USD », sinon le premier du SMS (le solde vient après). */
function readAmount(t: string) {
  const labelled = LABELLED.exec(t);
  if (labelled) return toMinor(labelled[1], labelled[2]);
  const a = CURRENCY_FIRST.exec(t);
  const b = AMOUNT_FIRST.exec(t);
  if (a && (!b || a.index < b.index)) return toMinor(a[2], a[1]);
  return b && toMinor(b[1], b[2]);
}

function toMinor(raw: string, code: string) {
  const currency = /^(USD|\$)$/i.test(code) ? "USD" : "CDF";
  const n = raw.replace(/\s/g, "");
  // Le dernier séparateur suivi de chiffres est la virgule décimale, sauf « 20.000 FC »
  const decimals = /[.,](\d+)$/.exec(n);
  const split = decimals && !(currency === "CDF" && decimals[1].length === 3) ? decimals : null;
  const whole = Number((split ? n.slice(0, split.index) : n).replace(/[.,]/g, ""));
  const cents = Number((split?.[1] ?? "").padEnd(2, "0").slice(0, 2));
  return { amountMinor: currency === "CDF" ? whole : whole * 100 + cents, currency };
}

export type PaymentSms = NonNullable<ReturnType<typeof parseSms>>;

export function parseSms(text: string) {
  const t = text.replace(/\s+/g, " ").trim();
  const airtel = AIRTEL.exec(t);
  const reference = airtel ? null : REFERENCE.exec(t);
  const id = (airtel ?? reference ?? GENERIC.exec(t))?.[1];
  if (!id) return null;
  const s = t.toLowerCase();
  const kind = /retir/.test(s)
    ? "withdrawal"
    : /envoy|transf[ée]r|vous avez pay[ée]|paiement de/.test(s)
      ? "sent"
      : /re[çc]u|d[ée]p[oô]t effectu[ée]/.test(s)
        ? "received"
        : "unknown";
  const sum = readAmount(t);
  return {
    id: id.toUpperCase(),
    kind,
    format: airtel ? "airtel" : reference ? "reference" : "generic",
    method: airtel ? "airtel" : null,
    amountMinor: sum?.amountMinor ?? null,
    currency: sum?.currency ?? "",
  };
}
