import { EN } from "./i18n/en";
import { LN } from "./i18n/ln";
import { SW } from "./i18n/sw";

export type Language = "fr" | "sw" | "ln" | "en";
export const LANGUAGES: [Language, string][] = [["fr", "Français"], ["sw", "Kiswahili"], ["ln", "Lingála"], ["en", "English"]];
const TABLES: Record<Language, Record<string, string>> = { fr: {}, sw: SW, ln: LN, en: EN };

let current: Language = "fr";
const listeners = new Set<() => void>();

export const language = () => current;
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Langue gardée dans ce navigateur ; le serveur la garde aussi pour les SMS (PUT /me/language). */
export function setLanguage(next: string | null) {
  if (!LANGUAGES.some(([code]) => code === next)) return;
  current = next as Language;
  localStorage.setItem("language", current);
  document.documentElement.lang = current;
  listeners.forEach((l) => l());
}

/** Traduit un texte écrit en français ; {1}, {2}… sont remplacés. Texte sans traduction : le français. */
export function tr(french: string, ...args: unknown[]): string {
  // Espace insécable avant « ? », « : », « » » : jamais seuls en début de ligne
  return (TABLES[current][french] ?? french).replace(/ (?=[?!:;»])/g, "\u00a0").replace(/\{(\d+)\}/g, (_, n) => {
    const value = args[Number(n) - 1];
    return value == null || value === false ? "" : String(value);
  });
}

/** Table code → libellé, traduite au moment de la lecture. */
export const labels = (table: Record<string, string>): Record<string, string> =>
  new Proxy(table, { get: (o, key) => (typeof key === "string" && o[key] !== undefined ? tr(o[key]) : undefined) });
