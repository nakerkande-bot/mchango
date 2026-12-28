import { labels, language, tr } from "./i18n";
export const STATUS = labels({ draft: "En préparation", active: "En cours", suspended: "Suspendu", closed: "Terminé" });
export const FREQUENCY = labels({ daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" });

/** Espaces insécables pleins : « 10 000 FC » se lit bien et n'est jamais coupé en fin de ligne. */
export const amount = (minor: number, currency: string) =>
  (currency === "USD"
    ? `${(minor / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} $`
    : `${minor.toLocaleString("fr-FR")} FC`
  ).replace(/\s/g, "\u00a0");

/** Saisie (« 20 000 », « 20,50 ») → unités mineures, ou null si invalide. */
export function parseAmount(text: string, currency: string): number | null {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!(currency === "USD" ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(clean)) return null;
  const minor = Math.round(Number(clean) * (currency === "USD" ? 100 : 1));
  return minor > 0 ? minor : null;
}

export const date = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const words = (iso: string, options: Intl.DateTimeFormatOptions) =>
  // Anglais avec le jour avant le mois, comme partout ailleurs dans l'app
  new Intl.DateTimeFormat([language() === "en" ? "en-GB" : language(), "fr"], { ...options, day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
/** « jeudi 31 décembre », dans la langue de l'app. */
export const day = (iso: string) => words(iso, { weekday: "long" });
/** « 31 décembre ». */
export const shortDay = (iso: string) => words(iso, {});
/** Date à Lubumbashi, comme le serveur ; `days` jours plus tard. */
export const today = (days = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lubumbashi" }).format(new Date(Date.now() + days * 86_400_000));
export const paydayLabel = (day: number, shift: string | null) =>
  day >= 31
    ? shift === "after" ? tr("Le dernier jour du mois (reporté si dimanche ou férié)") : tr("Le dernier jour du mois (avancé si dimanche ou férié)")
    : shift === "after" ? tr("Le {1} de chaque mois (reporté si dimanche ou férié)", day) : tr("Le {1} de chaque mois (avancé si dimanche ou férié)", day);
export const percent = (bps: number) => `${(bps / 100).toLocaleString("fr-FR")} %`;
export const METHODS = labels({ airtel: "Airtel Money", mpesa: "M-Pesa", orange: "Orange Money", cash: "Espèces", other: "Autre" });
export const dateTime = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
export const GOALS = labels({ school: "Minerval", business: "Commerce", housing: "Logement", health: "Santé", family: "Famille", equipment: "Équipement", other: "Autre" });
