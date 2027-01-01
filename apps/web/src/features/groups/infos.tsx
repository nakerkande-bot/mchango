"use client";

import { tr } from "@/lib/i18n";
import { amount, date, FREQUENCY, paydayLabel, percent, STATUS } from "@/lib/format";
import type { Group } from "@/lib/types";
import type { Board } from "@/features/cycles/cycles";
import { GoalSection } from "@/features/goals/goal";
import { Proposals } from "@/features/purchases/offers";
import { Swaps } from "@/features/swaps/swaps";
import { Icon } from "@/components/icons";
import { useLoad } from "@/components/ui-extra";
import { DeleteGroup } from "./manage";
import { PresidentAccounts } from "./replacement";

/** Onglet « Infos » : les règles de la tontine, et ce que j'y fais de temps en temps. */
export function Infos({ group: g, reload }: { group: Group; reload: () => Promise<void> }) {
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
      {g.payoutMode === "president" && (
        <>
          <p>{tr("Chaque membre paie le président, qui remet la somme au bénéficiaire du tour.")}</p>
          <PresidentAccounts group={g} changed={reload} />
        </>
      )}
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
        <DeleteGroup g={g} />
      ) : (
        g.myRole === "president" && g.status === "active" && <p>{tr("Des paiements sont déjà déclarés : cette tontine ne peut plus être supprimée.")}</p>
      )}
    </>
  );
}

function AskSwap({ group }: { group: Group }) {
  const { data, reload } = useLoad<Board>(`/groups/${group.id}/cycles`);
  return data && <Swaps part="ask" groupId={group.id} me={data.myMembershipId} cycles={data.cycles} changed={reload} />;
}
