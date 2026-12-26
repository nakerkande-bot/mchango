"use client";

import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, date, FREQUENCY, percent } from "@/lib/format";
import type { MyRecommendation } from "@/lib/types";
import { Action, useLoad } from "@/components/ui-extra";

/** Accueil : les tontines auxquelles un président me recommande. Je décide pour moi-même. */
export function Recommendations({ go }: { go: (to: string) => void }) {
  const { data, reload } = useLoad<MyRecommendation[]>("/me/recommendations");
  const decide = (id: string, decision: string) => async () => {
    const { groupId } = await api<{ groupId: string | null }>(`/network/recommendations/${id}/decision`, { decision });
    if (groupId) go(`g/${groupId}`);
    else await reload();
  };
  return data?.map((r) => (
    <section className="card invitation" key={r.id}>
      <h2>{tr("{1} vous recommande à la tontine « {2} »", r.recommendedBy, r.tontine)}</h2>
      <p>
        {amount(r.contributionAmountMinor, r.currency)} · {FREQUENCY[r.frequency] ?? r.frequency} · {tr("Membres ({1} sur {2})", r.memberCount, r.maxMembers)}
        <br />
        {tr("Premier tour : {1}", date(r.startDate))}
        {r.presidentFeeBps > 0 && tr(" · part du président {1}", percent(r.presidentFeeBps))}
      </p>
      <p>
        {r.status === "proposed"
          ? tr("Si vous dites oui, le président {1} verra votre nom et votre score.", r.presidentName)
          : r.status === "agreed"
            ? tr("Votre nom est transmis. Le président {1} doit encore accepter.", r.presidentName)
            : tr("Le président {1} vous accepte. En rejoignant, vous acceptez les règles ci-dessus.", r.presidentName)}
      </p>
      {r.status === "proposed" && <Action label={tr("Oui, montrez mon nom")} run={decide(r.id, "agree")} />}
      {r.status === "approved" && <Action label={tr("Rejoindre la tontine")} run={decide(r.id, "join")} />}
      <Action secondary label={tr("Non merci")} run={decide(r.id, "decline")} />
    </section>
  ));
}
