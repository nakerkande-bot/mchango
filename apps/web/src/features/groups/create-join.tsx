"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { amount, date, FREQUENCY, parseAmount, paydayLabel, percent, today } from "@/lib/format";
import type { Group, Preview } from "@/lib/types";
import { Field, Form } from "@/components/ui";
import { Select } from "@/components/ui-extra";

export function FeeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Select label={tr("Part du président")} value={value} onChange={onChange} options={Array.from({ length: 11 }, (_, i) => [String(i * 100), i ? tr("{1} % de la mise", i) : tr("Aucune")])} />;
}

/** Travailleurs, chaque mois : le tour tombe le jour de la paie. */
export function Payday(p: { day: string; setDay: (v: string) => void; shift: string; setShift: (v: string) => void }) {
  return (
    <>
      <Select
        label={tr("Jour de paie")}
        value={p.day}
        onChange={p.setDay}
        options={[["", tr("Pas de jour de paie")], ...Array.from({ length: 30 }, (_, i) => [String(i + 1), tr("Le {1}", i + 1)] as [string, string]), ["31", tr("Le dernier jour du mois")]]}
      />
      {p.day && (
        <Select
          label={tr("Si ce jour est un dimanche ou un jour férié")}
          value={p.shift}
          onChange={p.setShift}
          options={[["before", tr("Avancer au jour ouvré précédent")], ["after", tr("Reporter au jour ouvré suivant")]]}
        />
      )}
    </>
  );
}

export function CreateGroup({ open }: { open: (id: string) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("community");
  const [currency, setCurrency] = useState("CDF");
  const [value, setValue] = useState("");
  const [frequency, setFrequency] = useState("weekly");
  const [startDate, setStartDate] = useState(() => today());
  const [max, setMax] = useState("30");
  const [fee, setFee] = useState("0");
  const [payday, setPayday] = useState("");
  const [shift, setShift] = useState("before");
  const paydayAllowed = category === "workers" && frequency === "monthly";

  return (
    <Form
      submit={tr("Créer la tontine")}
      action={async () => {
        const minor = parseAmount(value, currency);
        if (!minor) throw new Error(tr("Montant invalide."));
        const group = await api<Group>("/groups", {
          name,
          category,
          currency,
          contributionAmountMinor: minor,
          frequency,
          startDate,
          maxMembers: Number(max),
          presidentFeeBps: Number(fee),
          ...(paydayAllowed && payday ? { payday: Number(payday), paydayShift: shift } : {}),
        });
        open(group.id);
      }}
    >
      <h1>{tr("Créer une tontine")}</h1>
      <Field label={tr("Nom")} required value={name} onChange={(e) => setName(e.target.value)} />
      <Select label={tr("Catégorie")} value={category} onChange={setCategory} options={[["community", tr("Communautaire")], ["organization", tr("Organisation")], ["workers", tr("Travailleurs")], ["religion", tr("Religion")]]} />
      <Select label={tr("Devise")} value={currency} onChange={setCurrency} options={[["CDF", tr("Francs congolais (FC)")], ["USD", tr("Dollars ($)")]]} />
      <Field label={tr("Montant de la cotisation")} inputMode="decimal" required value={value} onChange={(e) => setValue(e.target.value)} />
      <Select label={tr("Fréquence")} value={frequency} onChange={setFrequency} options={Object.entries(FREQUENCY)} />
      {paydayAllowed && <Payday day={payday} setDay={setPayday} shift={shift} setShift={setShift} />}
      <Field label={tr("Premier tour")} type="date" min={today()} required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      <Field label={tr("Nombre maximum de membres")} type="number" min={2} max={100} required value={max} onChange={(e) => setMax(e.target.value)} />
      <FeeSelect value={fee} onChange={setFee} />
    </Form>
  );
}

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
      </ul>
      <label className="check">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />{" "}{tr("J'accepte ce règlement.")}
      </label>
    </Form>
  );
}
