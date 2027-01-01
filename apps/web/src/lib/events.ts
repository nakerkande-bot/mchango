// Phrase lisible pour un événement du journal (apps/mobile/lib/ui/history/event_label.dart).
import { labels, tr } from "./i18n";
import { amount, date, METHODS } from "./format";

const CYCLE = labels({ upcoming: "à venir", open: "en cours", completed: "terminé", cancelled: "annulé" });

export function describe(action: string, payload: string, actor: string, currency: string): string {
  let p: Record<string, unknown> = {};
  try {
    p = JSON.parse(payload) ?? {};
  } catch {}
  const s = (key: string) => (p[key] == null ? "" : String(p[key]));
  switch (action) {
    case "groups.insert": return tr("{1} a créé la tontine « {2} »", actor, s("name"));
    case "groups.update":
      if (s("status") === "active") return tr("{1} a démarré la tontine", actor);
      return s("status") === "closed" ? tr("La tontine est terminée : tous les tours sont payés") : tr("{1} a modifié la tontine", actor);
    case "group.relaunched": return tr("{1} a relancé la tontine pour un nouveau cycle", actor);
    case "group.invitation_created": return tr("{1} a créé un code d'invitation", actor);
    case "network.visibility": return p.visible === true ? tr("{1} a rendu la tontine visible des autres présidents", actor) : tr("{1} a caché la tontine aux autres présidents", actor);
    case "network.link_requested": return tr("{1} a demandé la connexion entre cette tontine et « {2} »", actor, s("tontine"));
    case "network.link_accepted": return tr("Tontine connectée à « {1} »", s("tontine"));
    case "network.link_declined":
    case "network.link_cancelled": return tr("Demande de connexion avec « {1} » sans suite", s("tontine"));
    case "network.link_ended": return tr("Fin de la connexion avec « {1} »", s("tontine"));
    case "network.offer_proposed": return tr("{1} a proposé un achat à une tontine connectée (« {2} »)", actor, s("tontine"));
    case "group.terms_signed": return tr("{1} a signé le règlement", actor);
    case "group.turn_order_set": return s("mode") === "draw" ? tr("{1} a lancé le tirage au sort", actor) : tr("{1} a fixé l'ordre des tours", actor);
    case "memberships.insert":
      if (!p.rules_accepted_at) return tr("Un membre du cycle précédent est repris");
      return s("role") === "president" ? tr("{1} est président(e)", actor) : tr("{1} a rejoint la tontine", actor);
    case "memberships.update":
      if (s("status") === "left") return tr("{1} a quitté la tontine", actor);
      if (s("status") === "removed") return tr("{1} a retiré un membre de la tontine", actor);
      return s("turn_order") ? tr("Un membre reçoit au tour {1}", s("turn_order")) : tr("Ordre des tours effacé");
    case "staff.member_removed": return tr("Retrait de {1}. Motif : « {2} »", s("member_name"), s("reason"));
    case "cycles.insert": return tr("Tour {1} prévu le {2}", s("cycle_number"), date(s("due_date")));
    case "cycles.update": return tr("Tour {1} : {2}", s("cycle_number"), CYCLE[s("status")] ?? s("status"));
    case "contributions.insert":
      return tr("{1} a déclaré un paiement de {2} ({3}{4})", actor, amount(Number(s("amount_minor")), currency), METHODS[s("method")] ?? s("method"), s("tx_reference") && tr(", ID {1}", s("tx_reference")));
    case "contributions.update":
      if (s("status") === "confirmed") return tr("Paiement confirmé (reçu MCH-{1})", s("receipt_number").padStart(8, "0"));
      return s("status") === "disputed" ? tr("Paiement contesté") : s("status") === "rejected" ? tr("Paiement rejeté") : tr("Paiement mis à jour");
    case "confirmations.insert":
      if (s("decision") === "confirm") return tr("{1} a confirmé avoir reçu le paiement", actor);
      if (s("decision") === "witness") return tr("{1} a témoigné de la remise en espèces", actor);
      if (s("decision") === "validate") return tr("{1} a validé le paiement", actor);
      return s("decision") === "dispute" ? tr("{1} a contesté : « {2} »", actor, s("note")) : tr("{1} a répondu à une déclaration", actor);
    case "collection_accounts.insert": return tr("Numéro du président pour recevoir les paiements : {1}, {2}", METHODS[s("operator")] ?? s("operator"), s("phone"));
    case "collection_accounts.update":
      return s("status") === "lost"
        ? tr("Numéro du président déclaré perdu : {1}, {2}", METHODS[s("operator")] ?? s("operator"), s("phone"))
        : tr("Numéro du président retiré : {1}, {2}", METHODS[s("operator")] ?? s("operator"), s("phone"));
    case "collection_account_proposals.insert": return tr("{1} a proposé un nouveau numéro : {2}, {3}", actor, METHODS[s("operator")] ?? s("operator"), s("phone"));
    case "collection_account_proposals.update": return s("status") === "accepted" ? tr("Nouveau numéro accepté par la majorité") : tr("Nouveau numéro refusé : la proposition est annulée");
    case "collection_account_votes.insert": return p.accepted === true ? tr("{1} a accepté le nouveau numéro", actor) : tr("{1} a refusé le nouveau numéro", actor);
    case "remittances.insert":
      return tr("{1} a déclaré avoir remis {2} au bénéficiaire ({3}{4})", actor, amount(Number(s("amount_minor")), currency), METHODS[s("method")] ?? s("method"), s("tx_reference") && tr(", ID {1}", s("tx_reference")));
    case "remittances.update":
      if (s("status") === "confirmed" && s("receipt_number")) return tr("{1} a confirmé avoir reçu la somme de son tour (reçu MCH-{2})", actor, s("receipt_number").padStart(8, "0"));
      return s("status") === "confirmed" ? tr("{1} a confirmé avoir reçu la somme de son tour", actor) : tr("{1} a contesté la remise : « {2} »", actor, s("note"));
    case "disputes.insert": return tr("Litige ouvert");
    // Un avis de l'équipe ne ferme pas le litige
    case "disputes.update": return s("status") === "open" ? tr("Litige mis à jour") : tr("Litige clos");
    case "staff.dispute_note": return tr("Avis de l'équipe Mchango sur le litige : « {1} »", s("note"));
    default: return `${actor} : ${action}`;
  }
}
