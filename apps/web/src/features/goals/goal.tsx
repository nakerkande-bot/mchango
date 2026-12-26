"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { amount, date, GOALS, parseAmount } from "@/lib/format";
import { Field, Form } from "@/components/ui";
import { Action, Select, useLoad } from "@/components/ui-extra";

interface Goal {
  kind: string;
  label: string;
  targetAmountMinor: number | null;
  targetDate: string | null;
  sharedWithGroup: boolean;
}

export function GoalSection({ groupId, currency }: { groupId: string; currency: string }) {
  const { data, reload } = useLoad<{ goal: Goal | null }>(`/groups/${groupId}/goal`);
  const [editing, setEditing] = useState(false);
  if (!data) return null;
  const goal = data.goal;
  return (
    <>
      <h2>{tr("Mon objectif")}</h2>
      {goal && !editing && (
        <div className="card">
          <b>{goal.label}</b>
          <small>
            {GOALS[goal.kind]}
            {goal.targetAmountMinor && ` · ${amount(goal.targetAmountMinor, currency)}`}
            {goal.targetDate && tr(" · pour le {1}", date(goal.targetDate))}
            {goal.sharedWithGroup ? tr(" · visible du groupe") : tr(" · visible de moi seul")}
          </small>
          <Action
            secondary
            label={tr("Retirer")}
            run={async () => {
              await api(`/groups/${groupId}/goal`, undefined, "DELETE");
              await reload();
            }}
          />
        </div>
      )}
      {!editing && (
        <button className="secondary" onClick={() => setEditing(true)}>
          {goal ? tr("Modifier mon objectif") : tr("Dire ce que je ferai de ma mise")}
        </button>
      )}
      {editing && (
        <Edit
          goal={goal}
          currency={currency}
          save={async (next) => {
            await api(`/groups/${groupId}/goal`, next, "PUT");
            await reload();
            setEditing(false);
          }}
        />
      )}
    </>
  );
}

function Edit({ goal, currency, save }: { goal: Goal | null; currency: string; save: (g: Goal) => Promise<void> }) {
  const [kind, setKind] = useState(goal?.kind ?? "school");
  const [label, setLabel] = useState(goal?.label ?? "");
  const [target, setTarget] = useState(goal?.targetAmountMinor ? String(goal.targetAmountMinor / (currency === "USD" ? 100 : 1)) : "");
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? "");
  const [shared, setShared] = useState(goal?.sharedWithGroup ?? false);
  return (
    <Form
      submit={tr("Enregistrer")}
      action={async () => {
        const minor = target.trim() ? parseAmount(target, currency) : null;
        if (target.trim() && !minor) throw new Error(tr("Montant invalide."));
        await save({ kind, label: label.trim(), targetAmountMinor: minor, targetDate: targetDate || null, sharedWithGroup: shared });
      }}
    >
      <Select label={tr("Pour quoi ?")} value={kind} onChange={setKind} options={Object.entries(GOALS)} />
      <Field label={tr("En quelques mots")} required minLength={2} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
      <Field label={tr("Montant visé (facultatif)")} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
      <Field label={tr("Pour quand ? (facultatif)")} type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
      <label className="check">
        <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />{" "}{tr("Le montrer au groupe (sans le montant)")}
      </label>
    </Form>
  );
}
