"use client";

import { labels, tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { amount, date, METHODS } from "@/lib/format";
import { parseSms } from "@/lib/sms";
import type { Contribution, Cycle, CycleDetail, Group } from "@/lib/types";
import { Listen } from "@/components/listen";
import { Declare, MarkCash } from "./declare";
import { PaymentsToConfirm } from "./payments-to-confirm";
import { Swaps } from "@/features/swaps/swaps";
import { Icon, type IconName } from "@/components/icons";
import { PersonCard, Pill, type Tone } from "@/components/person";
import { Avatar, Field, Form } from "@/components/ui";
import { Action, Status, useLoad } from "@/components/ui-extra";

const PAYER = labels({
  expected: "À payer",
  late: "En retard",
  declared: "À vérifier",
  disputed: "Contesté",
  confirmed: "Confirmé",
  private: "Masqué",
});
const CYCLE = labels({ upcoming: "À venir", open: "En cours", completed: "Terminé", cancelled: "Annulé" });
/** Aspect d'un paiement : icône, couleur et part de l'anneau. Jamais la couleur seule. */
const PAYER_LOOK: Record<string, { icon: IconName; tone: Tone; value: number | null }> = {
  expected: { icon: "waiting", tone: "closed", value: null },
  late: { icon: "warningFill", tone: "low", value: null },
  declared: { icon: "clockFill", tone: "", value: 50 },
  disputed: { icon: "warningFill", tone: "low", value: 50 },
  confirmed: { icon: "checkFill", tone: "active", value: 100 },
  private: { icon: "lock", tone: "closed", value: null },
};
const CYCLE_LOOK: Record<string, { icon: IconName; tone: Tone }> = {
  upcoming: { icon: "calendar", tone: "closed" },
  open: { icon: "clockFill", tone: "" },
  completed: { icon: "checkFill", tone: "active" },
  cancelled: { icon: "rejectedFill", tone: "closed" },
};
const RISK = labels({
  tx_reused_after_rejection: "Ce numéro de transaction a déjà été présenté puis rejeté.",
  tx_date_mismatch: "La date inscrite dans l'ID ne correspond pas au jour du paiement.",
  sms_amount_mismatch: "Le SMS du payeur ne montre pas le montant de la cotisation.",
});

export function Cycles({ group, turn }: { group: Group; turn?: number }) {
  const { data, error, reload } = useLoad<{ myMembershipId: string; cycles: Cycle[] }>(`/groups/${group.id}/cycles`);
  const [chosen, setChosen] = useState<number | null>(turn ?? null);
  // Une réponse donnée d'un côté recharge l'autre : la rubrique du président et le détail du tour
  const [answered, setAnswered] = useState({ rubric: 0, detail: 0 });
  const photo = (id: string) => group.members.find((m) => m.membershipId === id)?.photo;
  if (!data) return <Status error={error} reload={reload} />;
  const open = data.cycles.find((c) => c.status === "open");
  const current = chosen ?? (open ?? data.cycles[0])?.cycleNumber;
  const refreshed = (detail: number) => async () => {
    await reload();
    setAnswered((v) => ({ rubric: v.rubric + 1, detail: v.detail + detail }));
  };
  return (
    <>
      {group.myRole === "president" && group.status === "active" && (
        <PaymentsToConfirm key={answered.rubric} group={group} show={setChosen} changed={refreshed(1)} />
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
          onClick={() => setChosen(c.cycleNumber)}
        />
      ))}
      {current && <Detail key={`${answered.detail}-${current}-${data.cycles.map((c) => c.beneficiary.membershipId).join()}`} group={group} number={current} next={open} show={setChosen} changed={refreshed(0)} arrive={turn !== undefined && chosen === turn} />}
      {group.status === "active" && <Swaps groupId={group.id} me={data.myMembershipId} cycles={data.cycles} changed={reload} />}
    </>
  );
}

type DetailProps = { group: Group; number: number; next?: Cycle; show: (n: number) => void; changed: () => Promise<void>; /** Venu du menu « À vérifier » : on descend jusqu'ici. */ arrive: boolean };

/** `next` : le tour en cours, montré quand celui qu'on regarde est terminé. */
function Detail({ group, number, next, show, changed, arrive }: DetailProps) {
  const base = `/groups/${group.id}/cycles/${number}`;
  const { data: c, error, reload } = useLoad<CycleDetail>(base);
  const title = useRef<HTMLHeadingElement>(null);
  const ready = c !== null && c !== undefined;
  useEffect(() => {
    if (arrive && ready) title.current?.scrollIntoView({ block: "start" });
  }, [arrive, ready]);
  if (!c) return <Status error={error} reload={reload} />;
  const refresh = async () => {
    await reload();
    await changed();
  };
  const me = c.myMembershipId;
  const photo = (id: string) => group.members.find((m) => m.membershipId === id)?.photo;
  const name = (id: string) => group.members.find((m) => m.membershipId === id)?.fullName ?? "";
  const beneficiary = c.beneficiaryMembershipId;
  const mine = c.payers.find((p) => p.membershipId === me);
  const fee = c.presidentFee;
  // Ni moi ni le bénéficiaire : le président chez qui payer en espèces, ou les témoins possibles
  const others = group.members.filter((m) => m.membershipId !== me && m.membershipId !== beneficiary);
  const canMark = group.myRole === "president" && me !== beneficiary && (c.status === "open" || c.status === "upcoming");
  if (c.status === "cancelled") {
    return (
      <>
        <h2>{tr("Tour {1} : {2}", number, CYCLE.cancelled)}</h2>
        <p className="warning">{tr("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer.")}</p>
      </>
    );
  }

  return (
    <>
      {c.status === "completed" && next && (
        <button className="turn on" onClick={() => show(next.cycleNumber)}>
          <Avatar name={next.beneficiary.fullName} photo={photo(next.beneficiary.membershipId)} size="big" />
          <small>{tr("Prochain à recevoir")}</small>
          <b>
            {next.beneficiary.membershipId === me
              ? tr("Tour {1} : vous recevez", next.cycleNumber)
              : tr("Tour {1} · {2}", next.cycleNumber, next.beneficiary.fullName)}
          </b>
        </button>
      )}
      <h2 className="receiver" ref={title}>
        <Avatar name={name(beneficiary)} photo={photo(beneficiary)} size="big" />
        {tr("Tour {1} : {2} reçoit", number, name(beneficiary))}
      </h2>
      <Listen
        parts={[
          group.name,
          me === beneficiary ? tr("Tour {1} : vous recevez", number) : tr("Tour {1} : {2} reçoit", number, name(beneficiary)),
          amount(group.contributionAmountMinor, group.currency),
          mine && PAYER[mine.status],
          tr("{1} paiements confirmés sur {2}", c.payers.filter((p) => p.status === "confirmed").length, c.payers.length),
        ]}
      />
      {error && <Status error={error} reload={reload} />}
      {c.status === "open" && mine && !mine.contribution && (
        <Declare
          title={tr("Payez {1} à {2}, puis déclarez-le", amount(group.contributionAmountMinor, group.currency), name(beneficiary))}
          submit={tr("J'ai payé")}
          amountMinor={group.contributionAmountMinor}
          currency={group.currency}
          to={name(beneficiary)}
          cash={{ president: others.find((m) => m.role === "president"), witnesses: others }}
          send={async (d) => {
            await api(`${base}/contributions`, { ...d, amountMinor: group.contributionAmountMinor });
            await refresh();
          }}
        />
      )}
      {me === beneficiary && c.status === "open" && c.payers.some((p) => p.status === "expected" || p.status === "late") && (
        <p>{tr("Le bouton « J'ai reçu » apparaît ici quand un membre déclare son paiement avec « J'ai payé ».")}</p>
      )}
      {me === beneficiary && c.status === "upcoming" && <p>{tr("Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé.")}</p>}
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
            others.filter((m) => m.membershipId === p.membershipId).map((m) => <MarkCash key={m.membershipId} group={group} base={base} payer={m} beneficiary={name(beneficiary)} done={refresh} />)}
          {p.awaitingPresident && <p>{tr("Le bénéficiaire a confirmé avoir reçu. Le président doit encore valider.")}</p>}
          {p.contribution && (
            <Decisions
              x={p.contribution}
              me={me}
              payer={p.membershipId}
              beneficiary={beneficiary}
              started={c.status !== "upcoming"}
              validates={group.myRole === "president" && p.awaitingPresident === true}
              answered={p.decisions.filter((d) => d.membershipId === me).map((d) => d.decision)}
              done={refresh}
            />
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
    </>
  );
}

function Dispute({ send }: { send: (note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (!open)
    return (
      <button className="link" onClick={() => setOpen(true)}>
        {tr("Signaler un problème")}
      </button>
    );
  return (
    <Form submit={tr("Envoyer la contestation")} action={() => send(note.trim())}>
      <Field label={tr("Que s'est-il passé ?")} required value={note} onChange={(e) => setNote(e.target.value)} />
    </Form>
  );
}

function Decisions({ x, me, payer, beneficiary, started, validates, answered, done }: { started: boolean; validates: boolean; x: Contribution; me: string; payer: string; beneficiary: string; answered: string[]; done: () => Promise<void> }) {
  const [checked, setChecked] = useState(false);
  const [sms, setSms] = useState("");
  const decide = async (body: object) => {
    await api(`/contributions/${x.id}/decisions`, body);
    await done();
  };
  const risky = x.risk && x.risk.level !== "green";
  const needsSms = x.risk?.level === "red" && x.method !== "cash";
  const open = x.status !== "confirmed" && x.status !== "rejected";

  return (
    <>
      {open && started && me === beneficiary && !answered.includes("confirm") && (
        <>
          {risky && (
            <div className="warning">
              <b>{tr("À vérifier avant de confirmer.")}</b>{" "}{tr("Ne confirmez jamais sous la pression : regardez votre solde.")}
              <ul>
                {x.risk!.reasons.map((r) => (RISK[r] ? <li key={r}>{RISK[r]}</li> : null))}
              </ul>
              {needsSms && (
                <label className="field">
                  <span>{tr("Collez le SMS de l'argent reçu")}</span>
                  <textarea rows={3} value={sms} onChange={(e) => setSms(e.target.value)} />
                </label>
              )}
              <label className="check">
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{" "}{tr("J'ai vérifié : l'argent est bien arrivé.")}
              </label>
            </div>
          )}
          <Action
            label={tr("J'ai reçu")}
            run={async () => {
              if (risky && !checked) throw new Error(tr("Cochez la case après avoir vérifié votre solde."));
              const received = needsSms ? parseSms(sms) : null;
              if (needsSms && !received) throw new Error(tr("Collez le SMS de l'argent reçu."));
              await decide({
                decision: "confirm",
                ...(risky ? { riskAcknowledged: true } : {}),
                ...(received ? { receivedTxReference: received.id } : {}),
              });
            }}
          />
        </>
      )}
      {open && me === x.witnessMembershipId && !answered.includes("witness") && (
        <Action label={tr("J'ai vu le paiement (témoin)")} run={() => decide({ decision: "witness" })} />
      )}
      {validates && <Action label={tr("Je valide")} run={() => decide({ decision: "validate" })} />}
      {/* Après « J'ai reçu », le bénéficiaire ne conteste plus */}
      {x.status === "declared" && me !== payer && !answered.includes("dispute") && !(me === beneficiary && answered.includes("confirm")) && <Dispute send={(note) => decide({ decision: "dispute", note })} />}
    </>
  );
}
