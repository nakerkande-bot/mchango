"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { remittanceStatus } from "@/lib/collection";
import { amount, dateTime, METHODS } from "@/lib/format";
import type { CycleDetail, Group, Remittance } from "@/lib/types";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Action } from "@/components/ui-extra";
import { Dispute } from "./decisions";
import { Declare } from "./declare";
import { REMITTANCE_LOOK } from "./looks";
import { PayeeNumber } from "./payee-number";

/** Le statut, écrit : « pas encore », « déclarée le… », « confirmée le… ». */
function statusText(r: Remittance) {
  switch (remittanceStatus(r)) {
    case "waiting": return tr("Pas encore");
    case "ready": return tr("À remettre");
    case "late": return tr("Remise en retard");
    case "declared": return tr("Déclarée le {1}", dateTime(r.payment!.declaredAt));
    case "disputed": return tr("Problème signalé");
    case "confirmed": return tr("Confirmée le {1}", dateTime(r.payment!.decidedAt!));
  }
}

type Props = { group: Group; cycle: CycleDetail; remittance: Remittance; done: () => Promise<void> };

/**
 * La somme que le président remet à la personne dont c'est le tour. Tout le groupe voit où elle en
 * est ; seul le président dit « J'ai remis », seul le bénéficiaire dit « J'ai reçu » (spec/president-collecteur.md).
 */
export function RemittanceCard({ group, cycle: c, remittance: r, done }: Props) {
  const me = c.myMembershipId;
  const to = group.members.find((m) => m.membershipId === c.beneficiaryMembershipId);
  const president = group.members.find((m) => m.membershipId === r.presidentMembershipId)?.fullName ?? tr("le président");
  const name = to?.fullName ?? "";
  const iReceive = me === c.beneficiaryMembershipId;
  const iGive = me === r.presidentMembershipId;
  const sum = amount(r.amountMinor, group.currency);
  const status = remittanceStatus(r);
  const look = REMITTANCE_LOOK[status];
  const p = r.payment;
  const answer = async (body: object) => {
    await api(`/remittances/${p!.id}/decisions`, body);
    await done();
  };
  return (
    <PersonCard
      name={name}
      photo={to?.photo}
      title={iReceive ? tr("Remise à {1} (vous)", name) : tr("Remise à {1}", name)}
      value={look.value}
      tone={look.tone}
      details={[sum, p && `${METHODS[p.method] ?? p.method}${p.txReference ? ` · ${p.txReference}` : ""}`]}
      pill={
        <Pill icon={look.icon} tone={look.tone}>
          {statusText(r)}
        </Pill>
      }
      aside={
        status === "confirmed" && (
          <a className="round" href={`#r/${p!.id}/remise`} aria-label={tr("Voir le reçu")} title={tr("Voir le reçu")}>
            <Icon name="receipt" />
          </a>
        )
      }
    >
      {status === "waiting" && <Waiting cycle={c} iGive={iGive} name={name} president={president} />}
      {status === "late" && <p className="warning">{tr("Tous les paiements sont confirmés depuis le {1}, et la somme n'est pas encore remise.", dateTime(r.readySince!))}</p>}
      {status === "ready" && !iGive && <p>{tr("Tous les paiements sont confirmés. {1} doit maintenant remettre la somme.", president)}</p>}
      {iGive && !p && r.ready && <Give group={group} number={c.cycleNumber} sum={sum} amountMinor={r.amountMinor} name={name} phone={to?.phone} done={done} />}
      {status === "declared" && !iReceive && <p>{tr("{1} doit encore dire « J'ai reçu ».", name)}</p>}
      {status === "disputed" && (
        <>
          {p!.note && <p>« {p!.note} »</p>}
          {!iReceive && <p>{tr("Parlez-en ensemble. Seule la réponse de {1} termine ce tour.", name)}</p>}
        </>
      )}
      {iReceive && (status === "declared" || status === "disputed") && (
        <>
          <p>{tr("{1} dit vous avoir remis {2}. Regardez votre compte, ou l'argent en main, avant de répondre.", president, sum)}</p>
          <Action label={tr("J'ai reçu {1}", sum)} run={() => answer({ decision: "confirm" })} />
          {status === "declared" && <Dispute send={(note) => answer({ decision: "dispute", note })} />}
        </>
      )}
    </PersonCard>
  );
}

/** Les paiements ne sont pas tous confirmés : un nombre de paiements, jamais un solde. */
function Waiting({ cycle: c, iGive, name, president }: { cycle: CycleDetail; iGive: boolean; name: string; president: string }) {
  const paid = c.payers.filter((p) => p.status === "confirmed").length;
  // Travailleurs : on ne compte pas ce que je n'ai pas le droit de voir
  const hidden = c.payers.some((p) => p.status === "private");
  if (c.status === "upcoming" && !hidden && paid === c.payers.length) return <p>{tr("La remise se fera quand le tour précédent sera terminé.")}</p>;
  return (
    <>
      {!hidden && <p>{tr("Paiements reçus : {1} sur {2}", paid, c.payers.length)}</p>}
      <p>{iGive ? tr("Attendez que tous les paiements soient confirmés, puis remettez toute la somme à {1}.", name) : tr("{1} remettra toute la somme quand tous les paiements seront confirmés.", president)}</p>
    </>
  );
}

/** Président : à qui, combien, puis « J'ai remis ». */
function Give({ group, number, sum, amountMinor, name, phone, done }: { group: Group; number: number; sum: string; amountMinor: number; name: string; phone?: string | null; done: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p>{tr("Remettez {1} à {2}, en une seule fois. Votre part est comprise dans cette somme.", sum, name)}</p>
      {phone && <PayeeNumber phone={phone} />}
      {open ? (
        <Declare
          submit={tr("J'ai remis {1}", sum)}
          amountMinor={amountMinor}
          currency={group.currency}
          to={name}
          send={async (d) => {
            await api(`/groups/${group.id}/cycles/${number}/remittance`, { method: d.method, txReference: d.txReference, offlineId: d.offlineId });
            await done();
          }}
        />
      ) : (
        <button type="button" className="primary" onClick={() => setOpen(true)}>
          {tr("J'ai remis {1}", sum)}
        </button>
      )}
    </>
  );
}
