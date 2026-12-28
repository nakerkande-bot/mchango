"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { amount, METHODS } from "@/lib/format";
import type { Group, Member } from "@/lib/types";
import { Choices } from "@/components/choices";
import { Icon } from "@/components/icons";
import { PersonCard } from "@/components/person";
import { SmsPaste } from "@/components/sms-paste";
import { Field, Form } from "@/components/ui";
import { Action } from "@/components/ui-extra";

export interface Declaration {
  method: string;
  offlineId: string;
  txReference?: string;
  witnessMembershipId?: string;
  smsCheck?: { pasted: boolean; format: string; amountMatches?: boolean };
}

type Props = {
  title?: string;
  submit: string;
  /** Écran entier : le bouton reste en bas. */
  dock?: boolean;
  amountMinor: number;
  currency: string;
  /** Qui doit recevoir. */
  to: string;
  /** Espèces : le président chez qui payer, ou à défaut les membres qui peuvent être témoins. */
  cash?: { president?: Member; witnesses: Member[] };
  send: (d: Declaration) => Promise<void>;
};

/** « J'ai payé » : le SMS collé suffit ; sinon, moyen de paiement et ID à la main. */
export function Declare({ title, submit, dock, amountMinor, currency, to, cash: cashAt, send }: Props) {
  const [method, setMethod] = useState("");
  const [tx, setTx] = useState("");
  const [witness, setWitness] = useState("");
  // Le même identifiant tant que le formulaire est ouvert : un renvoi ne crée pas de doublon
  const [offlineId] = useState(() => crypto.randomUUID());
  const cash = method === "cash";
  const methods = Object.entries(METHODS).filter(([m]) => cashAt || m !== "other");
  const president = cashAt?.president;

  const sms = (
      <SmsPaste
        amountMinor={amountMinor}
        currency={currency}
        to={to}
        onYes={(sms) =>
          send({
            method: sms.method ?? "other",
            offlineId,
            txReference: sms.id,
            smsCheck: {
              pasted: true,
              format: sms.format,
              ...(sms.amountMinor === null ? {} : { amountMatches: sms.amountMinor === amountMinor && sms.currency === currency }),
            },
          })
        }
      />
  );
  return (
      <Form
        dock={dock}
        note={dock ? tr("Mchango ne détient jamais votre argent.") : undefined}
        submit={method ? submit : tr("Choisissez comment vous avez payé")}
        disabled={!method}
        action={async () => {
          if (!cash && tx.trim().length < 5) throw new Error(tr("Entrez le numéro de la transaction reçu par SMS."));
          if (cash && cashAt && !president && !witness) throw new Error(tr("Choisissez un témoin."));
          await send({ method, offlineId, ...(cash ? { witnessMembershipId: president?.membershipId ?? (witness || undefined) } : { txReference: tx.trim() }) });
        }}
      >
        {title && (
          <p>
            <b>{title}</b>
          </p>
        )}
        {sms}
        <Choices
          title={tr("Comment avez-vous payé ?")}
          value={method}
          onChange={setMethod}
          options={methods.map(([value, label]) => ({ value, label, icon: value === "cash" ? "cash" : value === "other" ? "other" : "phone" }))}
        />
        {method && !cash && <Field label={tr("ID de la transaction")} value={tx} onChange={(e) => setTx(e.target.value)} />}
        {cash && president && (
          <>
            <p>{tr("En espèces, payez chez le président. Vous ou lui marquez le paiement ; il suffit d'une fois.")}</p>
            <PersonCard name={president.fullName} photo={president.photo} value={100} on details={[tr("Président"), president.phone]} />
          </>
        )}
        {cash && cashAt && !president && (
          <>
            <p>{tr("Touchez la personne qui a vu :")}</p>
            {cashAt.witnesses.map((m) => (
              <PersonCard
                key={m.membershipId}
                name={m.fullName}
                photo={m.photo}
                value={witness === m.membershipId ? 100 : null}
                on={witness === m.membershipId}
                aside={witness === m.membershipId && <Icon name="checkFill" />}
                onClick={() => setWitness(m.membershipId)}
              />
            ))}
          </>
        )}
      </Form>
  );
}

/** Président : « ce membre a payé en espèces chez moi ». Le bénéficiaire dit encore « J'ai reçu ». */
export function MarkCash({ group, base, payer, beneficiary, done }: { group: Group; base: string; payer: Member; beneficiary: string; done: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [offlineId] = useState(() => crypto.randomUUID());
  if (!asking)
    return (
      <button type="button" className="secondary" onClick={() => setAsking(true)}>
        {tr("A payé en espèces chez moi")}
      </button>
    );
  return (
    <div className="warning">
      <b>{tr("{1} vous a-t-il remis {2} en espèces ?", payer.fullName, amount(group.contributionAmountMinor, group.currency))}</b>
      <p>{tr("{1} dira ensuite « J'ai reçu » quand l'argent lui sera remis.", beneficiary)}</p>
      <Action
        label={tr("Oui, j'ai l'argent")}
        run={async () => {
          await api(`${base}/contributions`, { method: "cash", offlineId, amountMinor: group.contributionAmountMinor, payerMembershipId: payer.membershipId });
          await done();
        }}
      />
      <button type="button" className="link" onClick={() => setAsking(false)}>
        {tr("Annuler")}
      </button>
    </div>
  );
}
