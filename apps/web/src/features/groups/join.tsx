"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { amount, date, FREQUENCY, paydayLabel, percent } from "@/lib/format";
import type { Preview } from "@/lib/types";
import { Field, Form } from "@/components/ui";
import { CollectionNumbers, CollectionWarning } from "./collection";

export function JoinGroup({ open }: { open: (id: string) => void }) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [accepted, setAccepted] = useState(false);

  if (!preview) {
    return (
      <Form key="code" submit={tr("Voir la tontine")} action={async () => setPreview(await api<Preview>("/groups/preview", { code }))}>
        <h1>{tr("Rejoindre une tontine")}</h1>
        <Field label={tr("Code d'invitation")} placeholder="K7MP-Q2XW" autoCapitalize="characters" required value={code} onChange={(e) => setCode(e.target.value)} />
      </Form>
    );
  }
  return (
    <Form
      key="accept"
      submit={tr("Rejoindre")}
      action={async () => {
        if (!accepted) throw new Error(tr("Cochez la case pour accepter le règlement."));
        open((await api<{ groupId: string }>("/groups/join", { code, acceptRules: true })).groupId);
      }}
    >
      <h1>{preview.name}</h1>
      <ul>
        <li>{tr("Président(e) : {1}", preview.presidentName)}</li>
        <li>
          {FREQUENCY[preview.frequency]} : <b>{amount(preview.contributionAmountMinor, preview.currency)}</b>
        </li>
        <li>{tr("Premier tour : {1}", date(preview.startDate))}</li>
        {preview.payday && <li>{tr("Jour de paie : {1}", paydayLabel(preview.payday, preview.paydayShift))}</li>}
        <li>
          {tr("Membres : {1} sur {2}", preview.memberCount, preview.maxMembers)}
        </li>
        <li>{tr("Part du président : {1}", preview.presidentFeeBps ? tr("{1} de la mise", percent(preview.presidentFeeBps)) : tr("aucune"))}</li>
        {preview.payoutMode === "president" && <li>{tr("Chaque membre paie le président, qui remet la somme au bénéficiaire du tour.")}</li>}
      </ul>
      {preview.payoutMode === "president" && (
        <>
          <CollectionNumbers accounts={preview.collectionAccounts ?? []} />
          <CollectionWarning president={preview.presidentName} />
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />{" "}{tr("J'accepte ce règlement.")}
      </label>
    </Form>
  );
}
