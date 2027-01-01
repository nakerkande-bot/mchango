"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, METHODS } from "@/lib/format";
import type { CycleDetail, PaymentToVerify } from "@/lib/types";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Action, Status, type useLoad } from "@/components/ui-extra";
import { decide, DisputeForm, Received } from "./decisions";

/** Chargée par le menu du bas, qui en montre le nombre. */
type List = ReturnType<typeof useLoad<PaymentToVerify[]>>;

function question(p: PaymentToVerify) {
  const sum = amount(p.amountMinor, p.currency);
  if (p.myAction === "validate") return tr("{1} a confirmé avoir reçu l'argent. Validez-vous ce paiement ?", p.receiver.fullName);
  if (p.myAction === "witness") return tr("Avez-vous vu {1} remettre {2} à {3} ?", p.payer.fullName, sum, p.receiver.fullName);
  if (p.method === "cash" || p.method === "other") return tr("Avez-vous bien reçu {1} de {2} ?", sum, p.payer.fullName);
  return tr("{1} de {2} : est-ce bien arrivé dans votre compte Mobile Money ?", sum, p.payer.fullName);
}

/** Menu « À vérifier » : les paiements qui attendent ma réponse, toutes tontines confondues (spec/cycles.md). */
export function ToVerify({ list: { data, error, reload }, go }: { list: List; go: (to: string) => void }) {
  return (
    <>
      <h1>{tr("À vérifier")}</h1>
      {(!data || error) && <Status error={error} reload={reload} />}
      {data?.length === 0 && (
        <div className="center nothing">
          <span className="bubble">
            <Icon name="verify" size={44} />
          </span>
          <h2>{tr("Aucun paiement n'attend votre réponse.")}</h2>
          <p>{tr("Un paiement apparaît ici quand c'est à vous de répondre.")}</p>
        </div>
      )}
      {!!data?.length && <p>{tr("Regardez d'abord votre compte, ou l'argent en main.")}</p>}
      {data?.map((p) => (
          <PersonCard
            key={p.contributionId}
            name={p.payer.fullName}
            photo={p.payer.photo}
            value={50}
            tone={p.status === "disputed" ? "low" : ""}
            details={[
              tr("{1} · tour {2}", p.groupName, p.cycleNumber),
              `${METHODS[p.method] ?? p.method}${p.txReference ? ` · ${p.txReference}` : ""}`,
              p.kind === "presidentFee" && tr("Part du président"),
              p.kind === "remittance" && tr("Toute la somme de votre tour, remise par le président"),
            ]}
            pill={
              <Pill icon={p.status === "disputed" ? "warningFill" : "clockFill"} tone={p.status === "disputed" ? "low" : ""}>
                {p.status === "disputed" ? tr("Contesté") : tr("À vérifier")}
              </Pill>
            }
          >
            <Answers p={p} reload={reload} go={go} />
          </PersonCard>
        ))}
    </>
  );
}

/** La part du président et sa remise ont leur propre réponse, sans les vérifications d'un paiement de membre. */
const OTHER = { presidentFee: "president-fees", remittance: "remittances" };

/** « Non » ou « Oui » : la même réponse que sur la page du tour, avec les mêmes vérifications avant. */
function Answers({ p, reload, go }: { p: PaymentToVerify; reload: () => Promise<void>; go: (to: string) => void }) {
  const [refusing, setRefusing] = useState(false);
  const other = p.kind === "contribution" ? null : OTHER[p.kind];
  const answer = async (body: object) => {
    await (other ? api(`/${other}/${p.contributionId}/decisions`, body) : decide(p.contributionId, body));
    await reload();
  };
  const find = async () => {
    const cycle = await api<CycleDetail>(`/groups/${p.groupId}/cycles/${p.cycleNumber}`);
    return cycle.payers.map((r) => r.contribution).find((c) => c?.id === p.contributionId) ?? undefined;
  };
  // Déjà contesté, ou au président de valider : on va voir le tour
  const refusable = p.myAction !== "validate" && p.status === "declared";
  return (
    <>
      <b className="question">{question(p)}</b>
      {refusing ? (
        <DisputeForm cancel={() => setRefusing(false)} send={(note) => answer({ decision: "dispute", note })} />
      ) : (
        <div className="answers">
          <button type="button" className="secondary" onClick={() => (refusable ? setRefusing(true) : go(`g/${p.groupId}/${p.cycleNumber}`))}>
            {refusable ? tr("Non") : tr("Voir le tour")}
          </button>
          <div>
            {p.myAction === "validate" ? (
              <Action label={tr("Je valide")} run={() => answer({ decision: "validate" })} />
            ) : p.myAction === "witness" ? (
              <Action label={tr("Oui, j'ai vu")} run={() => answer({ decision: "witness" })} />
            ) : other ? (
              <Action label={tr("Oui, j'ai reçu")} run={() => answer({ decision: "confirm" })} />
            ) : (
              <Received find={find} label={tr("Oui, j'ai reçu")} done={reload} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
