"use client";

import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, date, FREQUENCY, paydayLabel, percent, STATUS } from "@/lib/format";
import type { Group } from "@/lib/types";
import type { Board } from "@/features/cycles/cycles";
import { GoalSection } from "@/features/goals/goal";
import { Proposals } from "@/features/purchases/offers";
import { Swaps } from "@/features/swaps/swaps";
import { Icon } from "@/components/icons";
import { Action, useLoad } from "@/components/ui-extra";

/** Onglet « Infos » : les règles de la tontine, et ce que j'y fais de temps en temps. */
export function Infos({ group: g }: { group: Group }) {
  return (
    <>
      <p>
        <span className={`pill ${g.status}`}>{STATUS[g.status] ?? g.status}</span>
      </p>
      <dl>
        <div>
          <dt>{FREQUENCY[g.frequency]}</dt>
          <dd>{amount(g.contributionAmountMinor, g.currency)}</dd>
        </div>
        <div>
          <dt>{tr("Premier tour")}</dt>
          <dd>{date(g.startDate)}</dd>
        </div>
      </dl>
      {g.payday && <p>{tr("Jour de paie : {1}", paydayLabel(g.payday, g.paydayShift))}</p>}
      <p>{tr("Part du président : {1}", g.presidentFeeBps ? tr("{1} de la mise", percent(g.presidentFeeBps)) : tr("aucune"))}</p>
      <div className="settings">
        <a className="link" href={`#h/${g.id}`}>
          <Icon name="history" />
          {tr("Voir l'historique vérifié")}
          <Icon name="chevron" size={18} />
        </a>
        <a className="link" href={`#n/${g.id}`}>
          <Icon name="network" />
          {tr("Tontines connectées")}
          <Icon name="chevron" size={18} />
        </a>
      </div>
      {g.status === "active" && <AskSwap group={g} />}
      <Proposals groupId={g.id} />
      {g.status !== "closed" && <GoalSection groupId={g.id} currency={g.currency} />}
      {g.canDelete ? (
        <Delete group={g} />
      ) : (
        g.myRole === "president" && g.status === "active" && <p>{tr("Des paiements sont déjà déclarés : cette tontine ne peut plus être supprimée.")}</p>
      )}
    </>
  );
}

/** Le président supprime sa tontine avant tout paiement (spec/suppression.md). */
function Delete({ group: g }: { group: Group }) {
  return (
    <Action
      danger
      label={tr("Supprimer la tontine")}
      run={async () => {
        const sure = [tr("Supprimer « {1} » ?", g.name), tr("Elle disparaîtra pour tous les membres, et ils seront prévenus par SMS. On ne peut pas revenir en arrière.")];
        if (!window.confirm(sure.join("\n\n"))) return;
        await api(`/groups/${g.id}/delete`, {});
        window.location.hash = "";
      }}
    />
  );
}

function AskSwap({ group }: { group: Group }) {
  const { data, reload } = useLoad<Board>(`/groups/${group.id}/cycles`);
  return data && <Swaps part="ask" groupId={group.id} me={data.myMembershipId} cycles={data.cycles} changed={reload} />;
}
