"use client";

import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { amount } from "@/lib/format";
import type { CycleDetail, Group } from "@/lib/types";
import { TopBar } from "@/components/bars";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/ui";
import { Status, useLoad } from "@/components/ui-extra";
import { Declare } from "./declare";

/** Écran « J'ai payé » : à qui, combien, son numéro, puis comment. */
export function PayScreen({ groupId, number, back }: { groupId: string; number: number; back: () => void }) {
  const base = `/groups/${groupId}/cycles/${number}`;
  const group = useLoad<Group>(`/groups/${groupId}`);
  const cycle = useLoad<CycleDetail>(base);
  const g = group.data;
  const c = cycle.data;
  const mine = c?.payers.find((p) => p.membershipId === c.myMembershipId);
  const done = !!c && (c.status !== "open" || !mine || !!mine.contribution);
  // Rien à payer (déjà déclaré, tour fini) : on montre le tour, et « retour » ne revient pas ici
  const leave = () => window.location.replace(`#g/${groupId}/${number}`);
  useEffect(() => {
    if (done) window.location.replace(`#g/${groupId}/${number}`);
  }, [done, groupId, number]);
  const to = g?.members.find((m) => m.membershipId === c?.beneficiaryMembershipId);
  const others = g?.members.filter((m) => m.membershipId !== c?.myMembershipId && m.membershipId !== to?.membershipId) ?? [];
  return (
    <>
      <TopBar title={tr("J'ai payé")} back={back} />
      {!g || !c || done || !to ? (
        <Status error={group.error ?? cycle.error} reload={() => Promise.all([group.reload(), cycle.reload()])} />
      ) : (
        <>
          <div className="line payee">
            <Avatar name={to.fullName} photo={to.photo} />
            <span>
              <small>{tr("À {1}", to.fullName)}</small>
              <b className="sum">{amount(g.contributionAmountMinor, g.currency)}</b>
              <small>
                {g.name} · {tr("Tour {1}", number)}
              </small>
            </span>
          </div>
          <PayeeNumber phone={to.phone} />
          <Declare
            dock
            submit={tr("Déclarer le paiement")}
            amountMinor={g.contributionAmountMinor}
            currency={g.currency}
            to={to.fullName}
            cash={{ president: others.find((m) => m.role === "president"), witnesses: others }}
            send={async (d) => {
              await api(`${base}/contributions`, { ...d, amountMinor: g.contributionAmountMinor });
              leave();
            }}
          />
        </>
      )}
    </>
  );
}

/** Le numéro à qui envoyer l'argent, avec « Copier » : on ne le recopie pas à la main. */
function PayeeNumber({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="number">
      <span>
        <small role="status">{copied ? tr("Numéro copié.") : tr("Son numéro")}</small>
        <b>{phone}</b>
      </span>
      <button
        type="button"
        className="link"
        onClick={async () => {
          // Navigateur qui refuse : le numéro reste affiché et se sélectionne à la main
          await navigator.clipboard.writeText(phone).then(() => setCopied(true), () => {});
        }}
      >
        <Icon name="copy" size={20} /> {tr("Copier")}
      </button>
    </div>
  );
}
