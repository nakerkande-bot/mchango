"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { emptyNumber, type NumberDraft, payoutBody } from "@/lib/collection";
import { amount, FREQUENCY, parseAmount, today } from "@/lib/format";
import type { Group } from "@/lib/types";
import { FeeSelect, Payday } from "./fields";
import { checkPayout, PayoutFields } from "./payout";
import { Field, Form } from "@/components/ui";
import { Action, Select } from "@/components/ui-extra";

/** Changer les règles avant le démarrage : les signatures déjà données sont effacées par l'API. */
export function EditGroup({ g, done }: { g: Group; done: () => Promise<void> }) {
  const usd = g.currency === "USD";
  const [name, setName] = useState(g.name);
  const [value, setValue] = useState(String(usd ? g.contributionAmountMinor / 100 : g.contributionAmountMinor));
  const [frequency, setFrequency] = useState(g.frequency);
  const [startDate, setStartDate] = useState(g.startDate.slice(0, 10));
  const [max, setMax] = useState(String(g.maxMembers));
  const [fee, setFee] = useState(String(g.presidentFeeBps));
  const [mode, setMode] = useState(g.payoutMode);
  const [numbers, setNumbers] = useState<NumberDraft[]>(g.collectionAccounts.length ? g.collectionAccounts : [emptyNumber()]);
  const [payday, setPayday] = useState(g.payday ? String(g.payday) : "");
  const [shift, setShift] = useState(g.paydayShift ?? "before");
  const paydayAllowed = g.category === "workers" && frequency === "monthly";
  return (
    <Form
      submit={tr("Enregistrer")}
      action={async () => {
        const minor = parseAmount(value, g.currency);
        if (!minor) throw new Error(tr("Montant invalide."));
        checkPayout(mode, numbers);
        if (g.terms?.signedBy.length && !window.confirm(tr("Changer les règles ? Chacun devra signer de nouveau."))) return;
        const paydayChange = paydayAllowed && payday ? { payday: Number(payday), paydayShift: shift } : g.payday ? { payday: null } : {};
        await api(`/groups/${g.id}`, { name: name.trim(), contributionAmountMinor: minor, frequency, startDate, maxMembers: Number(max), presidentFeeBps: Number(fee), ...payoutBody(mode, numbers), ...paydayChange }, "PATCH");
        await done();
      }}
    >
      <h2>{tr("Modifier la tontine")}</h2>
      <p>{tr("Vous pouvez changer avant le démarrage. Chacun devra signer de nouveau.")}</p>
      <Field label={tr("Nom de la tontine")} required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
      <Field label={tr("Montant de la cotisation")} inputMode="decimal" required value={value} onChange={(e) => setValue(e.target.value)} />
      <Select label={tr("Fréquence")} value={frequency} onChange={setFrequency} options={Object.entries(FREQUENCY)} />
      {paydayAllowed && <Payday day={payday} setDay={setPayday} shift={shift} setShift={setShift} />}
      <Field label={tr("Premier tour")} type="date" min={today()} required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      <Field label={tr("Nombre maximum de membres")} type="number" min={Math.max(2, g.members.length)} max={100} required value={max} onChange={(e) => setMax(e.target.value)} />
      <FeeSelect value={fee} onChange={setFee} />
      <PayoutFields mode={mode} setMode={setMode} numbers={numbers} setNumbers={setNumbers} />
    </Form>
  );
}

/** Tontine terminée : le président la relance une fois, avec ceux qui continuent (spec/relance.md). */
export function Closed({ g }: { g: Group }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(() => today(7));
  if (g.nextGroupId)
    return (
      <a className="link" href={`#g/${g.nextGroupId}`}>
        {tr("Voir le nouveau cycle")}
      </a>
    );
  if (g.myRole !== "president" || g.relaunched) return null;
  if (!open)
    return (
      <>
        <p>{tr("Tous les tours sont payés. Bravo !")}</p>
        <button className="primary" onClick={() => setOpen(true)}>
          {tr("Relancer la tontine")}
        </button>
      </>
    );
  return (
    <Form
      submit={tr("Relancer la tontine")}
      action={async () => {
        const membershipIds = g.members.map((m) => m.membershipId).filter((id) => !left.includes(id));
        if (membershipIds.length < 2) throw new Error(tr("Il faut au moins 2 membres pour relancer."));
        const next = await api<{ id: string }>(`/groups/${g.id}/relaunch`, { startDate, membershipIds });
        window.location.hash = `g/${next.id}`;
      }}
    >
      <h2>{tr("Qui continue ?")}</h2>
      {g.members.map((m) => (
        <label className="check" key={m.membershipId}>
          <input
            type="checkbox"
            disabled={m.role === "president"}
            checked={!left.includes(m.membershipId)}
            onChange={(e) => setLeft(e.target.checked ? left.filter((id) => id !== m.membershipId) : [...left, m.membershipId])}
          />
          {m.fullName}
        </label>
      ))}
      <p>
        <b>{amount(g.contributionAmountMinor, g.currency)}</b>
      </p>
      <Field label={tr("Premier tour")} type="date" min={today()} required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      <p>{tr("Les règles et l'ordre des tours sont repris. Vous pourrez les modifier. Chacun devra signer de nouveau.")}</p>
      {g.payoutMode === "president" && <p>{tr("Vous devrez redonner votre numéro Mobile Money avant les signatures.")}</p>}
    </Form>
  );
}

/** Le président supprime sa tontine avant tout paiement (spec/suppression.md). */
export function DeleteGroup({ g }: { g: Group }) {
  return (
    <Action
      danger
      label={tr("Supprimer la tontine")}
      run={async () => {
        const sure = [tr("Supprimer « {1} » ?", g.name), tr("Elle disparaîtra pour tous les membres, et ils seront prévenus par SMS. On ne peut pas revenir en arrière.")];
        if (!window.confirm(sure.join("\n\n"))) return;
        await api(`/groups/${g.id}/delete`, {});
        window.location.hash = "";
      }}
    />
  );
}
