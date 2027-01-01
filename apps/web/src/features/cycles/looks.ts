import { labels } from "@/lib/i18n";
import type { IconName } from "@/components/icons";
import type { Tone } from "@/components/person";
import type { RemittanceStatus } from "@/lib/collection";

export const PAYER = labels({
  expected: "À payer",
  late: "En retard",
  declared: "À vérifier",
  disputed: "Contesté",
  confirmed: "Confirmé",
  private: "Masqué",
});
export const CYCLE = labels({ upcoming: "À venir", open: "En cours", completed: "Terminé", cancelled: "Annulé" });
/** Aspect d'un paiement : icône, couleur et part de l'anneau. Jamais la couleur seule. */
export const PAYER_LOOK: Record<string, { icon: IconName; tone: Tone; value: number | null }> = {
  expected: { icon: "waiting", tone: "closed", value: null },
  late: { icon: "warningFill", tone: "low", value: null },
  declared: { icon: "clockFill", tone: "", value: 50 },
  disputed: { icon: "warningFill", tone: "low", value: 50 },
  confirmed: { icon: "checkFill", tone: "active", value: 100 },
  private: { icon: "lock", tone: "closed", value: null },
};
export const REMITTANCE_LOOK: Record<RemittanceStatus, { icon: IconName; tone: Tone; value: number | null }> = {
  waiting: PAYER_LOOK.expected,
  ready: PAYER_LOOK.expected,
  late: PAYER_LOOK.late,
  declared: PAYER_LOOK.declared,
  disputed: PAYER_LOOK.disputed,
  confirmed: PAYER_LOOK.confirmed,
};
export const CYCLE_LOOK: Record<string, { icon: IconName; tone: Tone }> = {
  upcoming: { icon: "calendar", tone: "closed" },
  open: { icon: "clockFill", tone: "" },
  completed: { icon: "checkFill", tone: "active" },
  cancelled: { icon: "rejectedFill", tone: "closed" },
};
