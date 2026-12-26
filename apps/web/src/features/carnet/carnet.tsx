"use client";

import { tr } from "@/lib/i18n";
import { amount, date, STATUS } from "@/lib/format";
import { Status, useLoad } from "@/components/ui-extra";

export interface Carnet {
  totals: { currency: string; paidMinor: number; receivedMinor: number }[];
  upcoming: { kind: string; groupId: string; groupName: string; cycleNumber: number; dueDate: string; amountMinor: number; currency: string; counterpart: string | null; late: boolean }[];
  groups: { groupId: string; name: string; status: string; currency: string; myTurn: { cycleNumber: number; dueDate: string } | null; paidCount: number; paidMinor: number; receivedCount: number; receivedMinor: number; pendingCount: number; goal: { label: string; progressPercent: number; reached: boolean } | null }[];
}

/** Versé et reçu, en un seul bloc : une ligne par monnaie utilisée. */
export function Totals({ totals }: { totals: Carnet["totals"] }) {
  const used = totals.filter((t) => t.paidMinor > 0 || t.receivedMinor > 0);
  if (!used.length) return <p className="card">{tr("Aucun paiement confirmé pour l'instant.")}</p>;
  return (
    <dl>
      <div>
        <dt>{tr("J'ai versé")}</dt>
        {used.map((t) => (
          <dd key={t.currency}>{amount(t.paidMinor, t.currency)}</dd>
        ))}
      </div>
      <div>
        <dt>{tr("J'ai reçu")}</dt>
        {used.map((t) => (
          <dd key={t.currency}>{amount(t.receivedMinor, t.currency)}</dd>
        ))}
      </div>
    </dl>
  );
}

export function CarnetScreen({ go }: { go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Carnet>("/me/carnet");
  if (!data) return <Status error={error} reload={reload} />;
  return (
    <>
      <h1>{tr("Mon carnet")}</h1>
      <Totals totals={data.totals} />
      <p>{tr("Seuls les paiements confirmés comptent. Ce n'est pas un solde : Mchango ne détient aucun fonds.")}</p>
      <h2>{tr("À venir")}</h2>
      {data.upcoming.length === 0 && <p>{tr("Rien à venir.")}</p>}
      {data.upcoming.map((u) => (
        <button className="turn" key={`${u.kind}${u.groupId}`} onClick={() => go(`g/${u.groupId}`)}>
          <b>
            {u.kind === "pay" ? tr("Payer {1} à {2}", amount(u.amountMinor, u.currency), u.counterpart) : tr("Mon tour : je reçois {1}", amount(u.amountMinor, u.currency))}
          </b>
          <small className={u.late ? "error" : ""}>
            {tr("{1} · tour {2} · {3} {4}", u.groupName, u.cycleNumber, u.late ? tr("en retard depuis le") : "le", date(u.dueDate))}
          </small>
        </button>
      ))}
      <h2>{tr("Par tontine")}</h2>
      {data.groups.map((g) => (
        <button className="turn" key={g.groupId} onClick={() => go(`g/${g.groupId}`)}>
          <b>{g.name}</b>
          <small>
            {STATUS[g.status] ?? g.status}
            {g.myTurn && tr(" · mon tour : {1} ({2})", g.myTurn.cycleNumber, date(g.myTurn.dueDate))}
          </small>
          <small>
            {tr("Versé {1} ({2}) · reçu {3} ({4}){5}", amount(g.paidMinor, g.currency), g.paidCount, amount(g.receivedMinor, g.currency), g.receivedCount, g.pendingCount > 0 && tr(" · {1} à confirmer", g.pendingCount))}
          </small>
          {g.goal && (
            <small>
              {g.goal.label} : {g.goal.reached ? tr("objectif atteint") : `${g.goal.progressPercent} %`}
            </small>
          )}
        </button>
      ))}
    </>
  );
}
