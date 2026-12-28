"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { date } from "@/lib/format";
import type { Cycle, Group } from "@/lib/types";
import { Swaps } from "@/features/swaps/swaps";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Status, useLoad } from "@/components/ui-extra";
import { CYCLE, CYCLE_LOOK } from "./looks";
import { PaymentsToConfirm } from "./payments-to-confirm";
import { Turn } from "./turn";

export interface Board {
  myMembershipId: string;
  cycles: Cycle[];
}

/** Onglet « Tour » : le tour en cours (ou `turn`, choisi) en entier, puis tous les tours. */
export function Cycles({ group, turn, go }: { group: Group; turn?: number; go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Board>(`/groups/${group.id}/cycles`);
  // Une réponse donnée d'un côté recharge l'autre : la rubrique du président et le détail du tour
  const [answered, setAnswered] = useState({ rubric: 0, detail: 0 });
  const photo = (id: string) => group.members.find((m) => m.membershipId === id)?.photo;
  if (!data) return <Status error={error} reload={reload} />;
  const open = data.cycles.find((c) => c.status === "open");
  const current = turn ?? (open ?? data.cycles[0])?.cycleNumber;
  const show = (n: number) => go(`g/${group.id}/${n}`);
  const refreshed = (detail: number) => async () => {
    await reload();
    setAnswered((v) => ({ rubric: v.rubric + 1, detail: v.detail + detail }));
  };
  const board = (
    <>
      {group.myRole === "president" && group.status === "active" && (
        <PaymentsToConfirm key={`r${answered.rubric}`} group={group} shown={current} show={show} changed={refreshed(1)} />
      )}
      <h2>{tr("Les tours")}</h2>
      {data.cycles.map((c) => (
        <PersonCard
          key={c.cycleNumber}
          name={c.beneficiary.fullName}
          photo={photo(c.beneficiary.membershipId)}
          title={tr("Tour {1} · {2}", c.cycleNumber, c.beneficiary.fullName)}
          // L'anneau se remplit avec les paiements confirmés
          value={c.expectedCount ? (100 * c.confirmedCount) / c.expectedCount : null}
          tone={CYCLE_LOOK[c.status]?.tone}
          badge={c.cycleNumber}
          details={[`${date(c.dueDate)} · ${tr("Payé : {1} sur {2}", c.confirmedCount, c.expectedCount)}`, c.beneficiary.goal && tr("Objectif : {1}", c.beneficiary.goal.label)]}
          pill={
            <Pill icon={CYCLE_LOOK[c.status]?.icon ?? "calendar"} tone={CYCLE_LOOK[c.status]?.tone ?? "closed"}>
              {CYCLE[c.status] ?? c.status}
            </Pill>
          }
          aside={<Icon name="chevron" size={20} />}
          on={c.cycleNumber === current}
          onClick={() => show(c.cycleNumber)}
        />
      ))}
    </>
  );
  return (
    <>
      {group.status === "active" && <Swaps part="answers" groupId={group.id} me={data.myMembershipId} cycles={data.cycles} changed={refreshed(1)} />}
      {current ? (
        <Turn
          key={`${answered.detail}-${current}-${data.cycles.map((c) => c.beneficiary.membershipId).join()}`}
          group={group}
          number={current}
          next={open}
          changed={refreshed(0)}
        >
          {board}
        </Turn>
      ) : (
        board
      )}
    </>
  );
}
