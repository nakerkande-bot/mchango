"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { STATUS } from "@/lib/format";
import type { Carnet, Group } from "@/lib/types";
import { byUrgency, GroupCard, NoGroupYet } from "@/features/groups/group-card";
import { Status, useLoad } from "@/components/ui-extra";

/** Page « Tontines » : toutes mes tontines, triées par urgence, et de quoi en ajouter une. */
export function MyGroups({ go }: { go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Group[]>("/groups");
  const carnet = useLoad<Carnet>("/me/carnet").data;
  const [filter, setFilter] = useState<string | null>(null);
  const groups = data && byUrgency(data);
  const statuses = [...new Set(groups?.map((g) => g.status))];
  // Le tri n'aide qu'à partir de quatre tontines : avant, on les voit toutes d'un coup d'œil
  const filterable = (groups?.length ?? 0) > 3 && statuses.length > 1;
  const chosen = filterable && filter && statuses.includes(filter) ? filter : null;
  return (
    <>
      <h1>{tr("Mes tontines")}</h1>
      {!groups && <Status error={error} reload={reload} />}
      {groups?.length === 0 && <NoGroupYet />}
      {filterable && (
        <div className="filters">
          {[null, ...statuses].map((s) => (
            <button key={s ?? "all"} aria-pressed={chosen === s} onClick={() => setFilter(s)}>
              {s === null ? tr("Toutes") : (STATUS[s] ?? s)}
            </button>
          ))}
        </div>
      )}
      {groups
        ?.filter((g) => !chosen || g.status === chosen)
        .map((g) => <GroupCard key={g.id} group={g} mine={carnet?.groups.find((c) => c.groupId === g.id)} go={go} />)}
      <div className="pair">
        <button className="secondary" onClick={() => go("join")}>
          {tr("Rejoindre")}
        </button>
        <button className="primary" onClick={() => go("new")}>
          {tr("Créer")}
        </button>
      </div>
    </>
  );
}
