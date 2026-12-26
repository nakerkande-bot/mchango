"use client";

import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, METHODS } from "@/lib/format";
import type { PaymentToVerify } from "@/lib/types";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Action, Status, useLoad } from "@/components/ui-extra";

const PATH = "/me/payments-to-verify";

/** Entrée « À vérifier » de l'accueil : toujours visible, dorée quand une réponse est attendue. */
export function ToVerifyEntry({ go }: { go: (to: string) => void }) {
  const count = useLoad<PaymentToVerify[]>(PATH).data?.length;
  return (
    <button className={`card open line ${count ? "buy" : ""}`} onClick={() => go("verify")}>
      <span className="bubble">
        <Icon name="verify" />
      </span>
      <span>
        <b>{tr("À vérifier")}</b>
        <small>
          {count === undefined
            ? tr("Voir les paiements qui attendent votre réponse")
            : count === 0
              ? tr("Aucun paiement n'attend votre réponse.")
              : count === 1
                ? tr("1 paiement attend votre réponse")
                : tr("{1} paiements attendent votre réponse", count)}
        </small>
      </span>
      {!!count && <span className="count">{count}</span>}
      <Icon name="chevron" />
    </button>
  );
}

function question(p: PaymentToVerify) {
  const sum = amount(p.amountMinor, p.currency);
  if (p.myAction === "validate") return tr("{1} a confirmé avoir reçu l'argent. Validez-vous ce paiement ?", p.receiver.fullName);
  if (p.myAction === "witness") return tr("Avez-vous vu {1} remettre {2} à {3} ?", p.payer.fullName, sum, p.receiver.fullName);
  if (p.method === "cash" || p.method === "other") return tr("Avez-vous bien reçu {1} de {2} ?", sum, p.payer.fullName);
  return tr("{1} de {2} : est-ce bien arrivé dans votre compte Mobile Money ?", sum, p.payer.fullName);
}

/** Menu « À vérifier » : les paiements qui attendent ma réponse, toutes tontines confondues (spec/cycles.md). */
export function ToVerify({ go }: { go: (to: string) => void }) {
  const { data, error, reload } = useLoad<PaymentToVerify[]>(PATH);
  const answer = async (p: PaymentToVerify) => {
    await api(`/contributions/${p.contributionId}/decisions`, { decision: p.myAction });
    await reload();
  };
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
      {!!data?.length && <p>{tr("Regardez d'abord votre compte Mobile Money, ou l'argent en main. Mchango ne voit pas votre argent.")}</p>}
      {data?.map((p) => {
        const turn = `g/${p.groupId}/${p.cycleNumber}`;
        return (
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
            ]}
            pill={
              <Pill icon={p.status === "disputed" ? "warningFill" : "clockFill"} tone={p.status === "disputed" ? "low" : ""}>
                {p.status === "disputed" ? tr("Contesté") : tr("À vérifier")}
              </Pill>
            }
          >
            <b>{question(p)}</b>
            {p.myAction === "validate" && <Action label={tr("Je valide")} run={() => answer(p)} />}
            {p.myAction === "witness" && <Action label={tr("J'ai vu le paiement (témoin)")} run={() => answer(p)} />}
            {/* « J'ai reçu » se donne sur le tour, qui montre les vérifications à faire avant */}
            <button className={p.myAction === "confirm" ? "primary" : "secondary"} onClick={() => go(turn)}>
              {p.myAction === "confirm" ? tr("Ouvrir et répondre") : tr("Voir le tour")}
            </button>
          </PersonCard>
        );
      })}
    </>
  );
}
