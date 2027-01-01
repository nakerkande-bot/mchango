"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import type { Group } from "@/lib/types";
import { Cycles } from "@/features/cycles/cycles";
import { Members } from "@/features/scores/scores";
import { Tabs, TopBar } from "@/components/bars";
import { Status, useLoad } from "@/components/ui-extra";
import { Draft } from "./draft";
import { Infos } from "./infos";
import { Closed } from "./manage";
import { ReplacementAlert } from "./replacement";

type Props = { id: string; userId: string; /** Le tour à montrer ; sinon, celui en cours. */ turn?: number; back: () => void; go: (to: string) => void };

/** Une tontine, en trois parties : le tour (ou la préparation), les membres, les infos. */
export function GroupScreen({ id, userId, turn, back, go }: Props) {
  const { data: g, error, reload } = useLoad<Group>(`/groups/${id}`);
  const [tab, setTab] = useState(0);
  return (
    <>
      <TopBar title={g?.name} back={back} />
      {(!g || error) && <Status error={error} reload={reload} />}
      {g && (
        <>
          <Tabs labels={[g.status === "draft" ? tr("Préparation") : tr("Tour"), tr("Membres"), tr("Infos")]} selected={tab} onSelect={setTab} />
          {tab === 1 ? (
            <Members group={g} />
          ) : tab === 2 ? (
            <Infos group={g} reload={reload} />
          ) : g.status === "draft" ? (
            <Draft g={g} userId={userId} reload={reload} />
          ) : (
            <>
              {g.status === "closed" && <Closed g={g} />}
              <ReplacementAlert group={g} changed={reload} />
              <Cycles group={g} turn={turn} go={go} />
            </>
          )}
        </>
      )}
    </>
  );
}
