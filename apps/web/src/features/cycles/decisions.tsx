"use client";

import { labels, tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { canReport } from "@/lib/collection";
import { parseSms } from "@/lib/sms";
import type { Contribution } from "@/lib/types";
import { Field, Form } from "@/components/ui";
import { Action } from "@/components/ui-extra";

const RISK = labels({
  tx_reused_after_rejection: "Ce numéro de transaction a déjà été présenté puis rejeté.",
  tx_date_mismatch: "La date inscrite dans l'ID ne correspond pas au jour du paiement.",
  sms_amount_mismatch: "Le SMS du payeur ne montre pas le montant de la cotisation.",
});

export const decide = (contributionId: string, body: object) => api(`/contributions/${contributionId}/decisions`, body);

const risky = (x: Contribution) => !!x.risk && x.risk.level !== "green";

/**
 * « J'ai reçu », avec les vérifications à faire avant quand le paiement est inhabituel (le serveur les
 * exige aussi). Depuis « À vérifier », `find` va chercher le paiement au moment de répondre.
 */
export function Received({ known, find, label, done }: { known?: Contribution; find?: () => Promise<Contribution | undefined>; label: string; done: () => Promise<void> }) {
  const [found, setFound] = useState<Contribution>();
  const [checked, setChecked] = useState(false);
  const [sms, setSms] = useState("");
  const shown = known ?? found;
  const warned = shown && risky(shown);
  const needsSms = (x: Contribution) => x.risk?.level === "red" && x.method !== "cash";
  return (
    <>
      {warned && (
        <div className="warning">
          <b>{tr("À vérifier avant de confirmer.")}</b> {tr("Ne confirmez jamais sous la pression : regardez votre solde.")}
          <ul>
            {shown.risk!.reasons.map((r) => (RISK[r] ? <li key={r}>{RISK[r]}</li> : null))}
          </ul>
          {needsSms(shown) && (
            <label className="field">
              <span>{tr("Collez le SMS de l'argent reçu")}</span>
              <textarea rows={3} value={sms} onChange={(e) => setSms(e.target.value)} />
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> {tr("J'ai vérifié : l'argent est bien arrivé.")}
          </label>
        </div>
      )}
      <Action
        label={label}
        run={async () => {
          const x = shown ?? (await find?.());
          // Paiement déjà réglé entre-temps : la liste rechargée le dira
          if (!x) return done();
          // Paiement inhabituel découvert à l'instant : on montre d'abord ce qu'il faut vérifier
          if (risky(x) && !warned) return setFound(x);
          if (warned && !checked) throw new Error(tr("Cochez la case après avoir vérifié votre solde."));
          const received = needsSms(x) ? parseSms(sms) : null;
          if (needsSms(x) && !received) throw new Error(tr("Collez le SMS de l'argent reçu."));
          await decide(x.id, {
            decision: "confirm",
            ...(warned ? { riskAcknowledged: true } : {}),
            ...(received ? { receivedTxReference: received.id } : {}),
          });
          await done();
        }}
      />
    </>
  );
}

/** Dire ce qui ne va pas : une contestation a toujours une raison. */
export function DisputeForm({ send, cancel }: { send: (note: string) => Promise<void>; cancel?: () => void }) {
  const [note, setNote] = useState("");
  return (
    <>
      <Form submit={tr("Envoyer la contestation")} action={() => send(note.trim())}>
        <Field label={tr("Que s'est-il passé ?")} required value={note} onChange={(e) => setNote(e.target.value)} />
      </Form>
      {cancel && (
        <button type="button" className="link" onClick={cancel}>
          {tr("Annuler")}
        </button>
      )}
    </>
  );
}

export function Dispute({ send }: { send: (note: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  if (open) return <DisputeForm send={send} />;
  return (
    <button className="link" onClick={() => setOpen(true)}>
      {tr("Signaler un problème")}
    </button>
  );
}

/** Payeur : le président qui collecte ne répond pas depuis 48 h. Le groupe voit le problème ; lui seul peut encore confirmer. */
export function Report({ x, done }: { x: Contribution; done: () => Promise<void> }) {
  if (!canReport(x.declaredAt)) return null;
  return (
    <>
      <p>{tr("Le président n'a pas répondu depuis plus de 48 heures.")}</p>
      <Dispute
        send={async (note) => {
          await api(`/contributions/${x.id}/report`, { note });
          await done();
        }}
      />
    </>
  );
}

type Props = { started: boolean; validates: boolean; x: Contribution; me: string; payer: string; /** Celui qui dit « J'ai reçu ». */ receiver: string; answered: string[]; done: () => Promise<void> };

/** Ce que je peux répondre à un paiement, selon mon rôle dans ce tour. */
export function Decisions({ x, me, payer, receiver, started, validates, answered, done }: Props) {
  const answer = async (body: object) => {
    await decide(x.id, body);
    await done();
  };
  const open = x.status !== "confirmed" && x.status !== "rejected";
  return (
    <>
      {open && started && me === receiver && !answered.includes("confirm") && <Received known={x} label={tr("J'ai reçu")} done={done} />}
      {open && me === x.witnessMembershipId && !answered.includes("witness") && (
        <Action label={tr("J'ai vu le paiement (témoin)")} run={() => answer({ decision: "witness" })} />
      )}
      {validates && <Action label={tr("Je valide")} run={() => answer({ decision: "validate" })} />}
      {/* Après « J'ai reçu », on ne conteste plus */}
      {x.status === "declared" && me !== payer && !answered.includes("dispute") && !(me === receiver && answered.includes("confirm")) && <Dispute send={(note) => answer({ decision: "dispute", note })} />}
    </>
  );
}
