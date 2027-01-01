"use client";

import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, METHODS } from "@/lib/format";
import type { Cycle, CycleDetail, Group } from "@/lib/types";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Avatar } from "@/components/ui";
import { Action, Status, useLoad } from "@/components/ui-extra";
import { Decisions, Dispute, Report } from "./decisions";
import { Declare, MarkCash } from "./declare";
import { PAYER, PAYER_LOOK } from "./looks";
import { RemittanceCard } from "./remittance";
import { TurnSummary } from "./turn-summary";

type Props = { group: Group; number: number; next?: Cycle; changed: () => Promise<void>; /** La suite de la page : le bouton « J'ai payé » reste en bas. */ children: ReactNode };

/** `next` : le tour en cours, montré quand celui qu'on regarde est terminé. */
export function Turn({ group, number, next, changed, children }: Props) {
  const base = `/groups/${group.id}/cycles/${number}`;
  const { data: c, error, reload } = useLoad<CycleDetail>(base);
  if (!c) return <Status error={error} reload={reload} />;
  const refresh = async () => {
    await reload();
    await changed();
  };
  const me = c.myMembershipId;
  const photo = (id: string) => group.members.find((m) => m.membershipId === id)?.photo;
  const name = (id: string) => group.members.find((m) => m.membershipId === id)?.fullName ?? "";
  const beneficiary = c.beneficiaryMembershipId;
  // Celui que l'on paie et qui dit « J'ai reçu » : le bénéficiaire, ou le président s'il collecte
  const receiver = c.receiverMembershipId;
  const mine = c.payers.find((p) => p.membershipId === me);
  const mustPay = c.status === "open" && mine && !mine.contribution;
  const fee = c.presidentFee;
  // Ni moi ni celui qui reçoit : le président chez qui payer en espèces, ou les témoins possibles
  const others = group.members.filter((m) => m.membershipId !== me && m.membershipId !== receiver);
  const canMark = group.myRole === "president" && me !== receiver && (c.status === "open" || c.status === "upcoming");
  if (c.status === "cancelled") return (
      <>
        <TurnSummary group={group} cycle={c} />
        {children}
      </>
    );

  return (
    <>
      {c.status === "completed" && next && (
        <a className="turn on" href={`#g/${group.id}/${next.cycleNumber}`}>
          <Avatar name={next.beneficiary.fullName} photo={photo(next.beneficiary.membershipId)} size="big" />
          <small>{tr("Prochain à recevoir")}</small>
          <b>
            {next.beneficiary.membershipId === me
              ? tr("Tour {1} : vous recevez", next.cycleNumber)
              : tr("Tour {1} · {2}", next.cycleNumber, next.beneficiary.fullName)}
          </b>
        </a>
      )}
      <TurnSummary group={group} cycle={c} />
      {error && <Status error={error} reload={reload} />}
      {c.remittance && <RemittanceCard group={group} cycle={c} remittance={c.remittance} done={refresh} />}
      {me === receiver && c.status === "open" && c.payers.some((p) => p.status === "expected" || p.status === "late") && (
        <p>{tr("Le bouton « J'ai reçu » apparaît ici quand un membre déclare son paiement avec « J'ai payé ».")}</p>
      )}
      {me === receiver && me === beneficiary && c.status === "upcoming" && <p>{tr("Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé.")}</p>}
      <h2>{tr("Paiements")}</h2>
      {c.payers.map((p) => (
        <PersonCard
          key={p.membershipId}
          name={p.fullName}
          photo={photo(p.membershipId)}
          title={p.membershipId === me ? tr("{1} (vous)", p.fullName) : undefined}
          value={PAYER_LOOK[p.status]?.value}
          tone={PAYER_LOOK[p.status]?.tone}
          details={[
            p.contribution && `${METHODS[p.contribution.method] ?? p.contribution.method}${p.contribution.txReference ? ` · ${p.contribution.txReference}` : ""}${p.contribution.isLate ? tr(" · en retard") : ""}`,
          ]}
          pill={
            <Pill icon={PAYER_LOOK[p.status]?.icon ?? "waiting"} tone={PAYER_LOOK[p.status]?.tone ?? "closed"}>
              {PAYER[p.status] ?? p.status}
            </Pill>
          }
          aside={
            p.contribution?.status === "confirmed" && (
              <a className="round" href={`#r/${p.contribution.id}`} aria-label={tr("Voir le reçu")} title={tr("Voir le reçu")}>
                <Icon name="receipt" />
              </a>
            )
          }
        >
          {canMark &&
            (p.status === "expected" || p.status === "late") &&
            others.filter((m) => m.membershipId === p.membershipId).map((m) => <MarkCash key={m.membershipId} group={group} base={base} payer={m} beneficiary={name(receiver)} done={refresh} />)}
          {p.awaitingPresident && <p>{tr("Le bénéficiaire a confirmé avoir reçu. Le président doit encore valider.")}</p>}
          {p.contribution && (
            <Decisions
              x={p.contribution}
              me={me}
              payer={p.membershipId}
              receiver={receiver}
              // Le président qui collecte confirme dès qu'il reçoit, même en avance
              started={c.status !== "upcoming" || receiver !== beneficiary}
              validates={group.myRole === "president" && p.awaitingPresident === true}
              answered={p.decisions.filter((d) => d.membershipId === me).map((d) => d.decision)}
              done={refresh}
            />
          )}
          {group.payoutMode === "president" && p.membershipId === me && p.contribution?.status === "declared" && !p.decisions.some((d) => d.membershipId === receiver && d.decision === "confirm") && (
            <Report x={p.contribution} done={refresh} />
          )}
        </PersonCard>
      ))}
      {fee && (
        <div className="card">
          <b>{tr("Part du président : {1}", amount(fee.amountMinor, group.currency))}</b>
          <p>
            {fee.payment
              ? `${fee.payment.status === "confirmed" ? tr("Reçue") : fee.payment.status === "disputed" ? tr("Problème signalé") : tr("Déclarée, à confirmer")}${fee.payment.txReference ? ` · ${fee.payment.txReference}` : ""}`
              : tr("Pas encore payée.")}
          </p>
          {me === beneficiary && !fee.payment && (
            <Declare
              title={tr("Payez le président ({1}), puis déclarez-le", name(fee.presidentMembershipId))}
              submit={tr("J'ai payé le président")}
              amountMinor={fee.amountMinor}
              currency={group.currency}
              to={name(fee.presidentMembershipId)}
              send={async (d) => {
                await api(`${base}/president-fee`, { method: d.method, txReference: d.txReference, offlineId: d.offlineId });
                await refresh();
              }}
            />
          )}
          {me === fee.presidentMembershipId && fee.payment && ["declared", "disputed"].includes(fee.payment.status) && (
            <>
              <Action
                label={tr("J'ai reçu")}
                run={async () => {
                  await api(`/president-fees/${fee.payment!.id}/decisions`, { decision: "confirm" });
                  await refresh();
                }}
              />
              {fee.payment.status === "declared" && (
                <Dispute
                  send={async (note) => {
                    await api(`/president-fees/${fee.payment!.id}/decisions`, { decision: "dispute", note });
                    await refresh();
                  }}
                />
              )}
            </>
          )}
        </div>
      )}
      {children}
      {mustPay && (
        <div className="dock">
          <a className="primary" href={`#p/${group.id}/${number}`}>
            {tr("J'ai payé {1}", amount(group.contributionAmountMinor, group.currency))}
          </a>
        </div>
      )}
    </>
  );
}
