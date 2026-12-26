"use client";

import { language, tr } from "@/lib/i18n";
import { Icon } from "./icons";

/** Voix essayées dans l'ordre. Le lingala n'en a presque jamais : la voix française le lit. */
const VOICES = { fr: ["fr"], sw: ["sw"], ln: ["ln", "fr"], en: ["en"] };

/** Lit l'essentiel de l'écran, pour les membres qui lisent peu. */
export function Listen({ parts, round }: { parts: (string | false | null | undefined)[]; round?: boolean }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const label = tr("Écouter");
  return (
    <button
      className={round ? "round listen" : "secondary listen"}
      aria-label={round ? label : undefined}
      onClick={() => {
        const text = parts.filter(Boolean).join(". ").replace(/[ \u00a0\u202f]FC/g, ` ${tr("francs")}`).replace(/[ \u00a0\u202f]\$/g, ` ${tr("dollars")}`);
        const speech = new SpeechSynthesisUtterance(text);
        const voices = speechSynthesis.getVoices();
        const wanted = VOICES[language()].find((code) => voices.some((v) => v.lang.toLowerCase().startsWith(code))) ?? VOICES[language()][0];
        speech.voice = voices.find((v) => v.lang.toLowerCase().startsWith(wanted)) ?? null;
        speech.lang = speech.voice?.lang ?? wanted;
        speech.rate = 0.85;
        speechSynthesis.cancel();
        speechSynthesis.speak(speech);
      }}
    >
      <Icon name="sound" />
      {!round && label}
    </button>
  );
}
