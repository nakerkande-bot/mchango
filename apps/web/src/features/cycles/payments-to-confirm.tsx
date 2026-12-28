"use client";

import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, METHODS } from "@/lib/format";
import type { Group, PaymentToConfirm } from "@/lib/types";
import { PersonCard, Pill } from "@/components/person";
import { Action, Status, useLoad } from "@/components/ui-extra";

/**
 * Rubrique du président : il valide après le « J'ai reçu » du bénéficiaire, jamais à sa place.
 * `shown` : le tour affiché au-dessus, dont les paiements ont déjà leurs boutons ; on ne les répète pas.
 */
export function PaymentsToConfirm({ group, shown, show, changed }: { group: Group; shown?: number; show: (n: number) => void; changed: () => Promise<void> }) {
  const { data, error, reload } = useLoad<PaymentToConfirm[]>(`/groups/${group.id}/payments-to-confirm`);
  const photo = (id: string) => group.members.find((m) => m.membershipId === id)?.photo;
  const decide = async (p: PaymentToConfirm) => {
    await api(`/contributions/${p.contributionId}/decisions`, { decision: p.myAction });
    await changed();
  };
  const others = data?.filter((p) => p.cycleNumber !== shown);
  if (others?.length === 0 && shown && !error) return null;
  return (
    <>
      <h2>{tr("Paiements à confirmer")}</h2>
      {(!data || error) && <Status error={error} reload={reload} />}
      {others?.length === 0 && <p>{tr("Rien à confirmer pour l'instant. Un paiement apparaît ici quand un membre touche « J'ai payé ».")}</p>}
      {others?.map((p) => (
        <PersonCard
          key={p.contributionId}
          name={p.payer.fullName}
          photo={photo(p.payer.membershipId)}
          title={tr("{1} à {2}", p.payer.fullName, p.receiver.fullName)}
          value={50}
          tone={p.status === "disputed" ? "low" : ""}
          details={[
            tr("Tour {1} · {2}", p.cycleNumber, amount(p.amountMinor, group.currency)),
            `${METHODS[p.method] ?? p.method}${p.txReference ? ` · ${p.txReference}` : ""}`,
          ]}
          pill={
            p.status === "disputed" ? (
              <Pill icon="warningFill" tone="low">
                {tr("Contesté")}
              </Pill>
            ) : (
              <Pill icon="clockFill" tone="">
                {tr("À vérifier")}
              </Pill>
            )
          }
        >
          {!p.started ? (
            <p>{tr("Ce tour n'a pas encore commencé. « J'ai reçu » apparaîtra quand le tour précédent sera terminé.")}</p>
          ) : (
            p.waitingFor.length > 0 && <p>{tr("En attente de : {1}", p.waitingFor.join(", "))}</p>
          )}
          {p.myAction === "validate" && <Action label={tr("Je valide")} run={() => decide(p)} />}
          {p.myAction === "witness" && <Action label={tr("J'ai vu le paiement (témoin)")} run={() => decide(p)} />}
          {/* « J'ai reçu » se fait sur le tour, qui montre les vérifications à faire avant */}
          {p.myAction === "confirm" && (
            <button className="primary" onClick={() => show(p.cycleNumber)}>
              {tr("Ouvrir le tour {1}", p.cycleNumber)}
            </button>
          )}
        </PersonCard>
      ))}
    </>
  );
}
