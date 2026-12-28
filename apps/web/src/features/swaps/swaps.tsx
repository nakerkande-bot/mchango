"use client";

import { labels, tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { Cycle } from "@/lib/types";
import { Field, Form } from "@/components/ui";
import { Action, Select, useLoad } from "@/components/ui-extra";

interface Swap {
  id: string;
  requester: { membershipId: string; fullName: string };
  target: { membershipId: string; fullName: string };
  requesterCycleNumber: number;
  targetCycleNumber: number;
  reason: string | null;
  compensation: { kind: string; note: string | null } | null;
  status: string;
  expiresAt: string;
}

const STATUS = labels({ pending: "En attente", accepted: "Accepté", declined: "Refusé", cancelled: "Annulé", expired: "Expiré" });
const KINDS = labels({ none: "Rien", money: "Argent", gift: "Cadeau", service: "Service" });

/** `answers` : les échanges en attente et leurs réponses. `ask` : tous les échanges, et en demander un. */
export function Swaps({ part, groupId, me, cycles, changed }: { part: "answers" | "ask"; groupId: string; me: string; cycles: Cycle[]; changed: () => Promise<void> }) {
  const { data, reload } = useLoad<Swap[]>(`/groups/${groupId}/swaps`);
  const [asking, setAsking] = useState(false);
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState("none");
  const [note, setNote] = useState("");

  const free = cycles.filter((c) => c.status !== "completed" && c.status !== "cancelled" && c.declaredCount === 0);
  const mine = free.find((c) => c.beneficiary.membershipId === me);
  const others = free.filter((c) => c.beneficiary.membershipId !== me);
  const waiting = data?.some((s) => s.status === "pending" && s.requester.membershipId === me);
  const answer = async (id: string, what: string) => {
    try {
      await api(`/swaps/${id}/${what}`, {});
    } finally {
      await reload();
      await changed();
    }
  };

  const shown = part === "ask" ? data : data?.filter((s) => s.status === "pending" && (s.requester.membershipId === me || s.target.membershipId === me));
  const askable = part === "ask" && !!mine && others.length > 0 && !waiting;
  // Rien à montrer : pas de titre tout seul
  if (!shown?.length && !askable) return null;
  return (
    <>
      <h2>{tr("Échanges de tour")}</h2>
      {shown?.map((s) => (
        <div className="card" key={s.id}>
          <b>
            {tr("{1} (tour {2}) ⇄ {3} (tour {4})", s.requester.fullName, s.requesterCycleNumber, s.target.fullName, s.targetCycleNumber)}
          </b>
          <small>
            {STATUS[s.status] ?? s.status}
            {s.status === "pending" && tr(" · réponse avant le {1}", dateTime(s.expiresAt))}
          </small>
          {s.reason && <p>« {s.reason} »</p>}
          {s.compensation && s.compensation.kind !== "none" && (
            <p>
              {tr("En échange ({1}) : {2}", KINDS[s.compensation.kind], s.compensation.note)}
            </p>
          )}
          {s.status === "pending" && s.target.membershipId === me && (
            <>
              <Action label={tr("Accepter l'échange")} run={() => answer(s.id, "accept")} />
              <Action secondary label={tr("Refuser")} run={() => answer(s.id, "decline")} />
            </>
          )}
          {s.status === "pending" && s.requester.membershipId === me && (
            <Action secondary label={tr("Retirer ma demande")} run={() => answer(s.id, "cancel")} />
          )}
        </div>
      ))}
      {askable && !asking && (
        <button className="secondary" onClick={() => setAsking(true)}>
          {tr("Demander à échanger mon tour")}
        </button>
      )}
      {part === "ask" && asking && (
        <Form
          submit={tr("Envoyer la demande")}
          action={async () => {
            if (!target) throw new Error(tr("Choisissez avec qui échanger."));
            if (kind !== "none" && !note.trim()) throw new Error(tr("Décrivez ce que vous proposez en échange."));
            await api(`/groups/${groupId}/swaps`, {
              targetMembershipId: target,
              reason: reason.trim() || undefined,
              compensation: kind === "none" ? undefined : { kind, note: note.trim() },
            });
            setAsking(false);
            await reload();
          }}
        >
          <Select
            label={tr("Échanger avec")}
            value={target}
            onChange={setTarget}
            options={[["", tr("Choisir…")], ...others.map((c) => [c.beneficiary.membershipId, tr("{1} (tour {2})", c.beneficiary.fullName, c.cycleNumber)] as [string, string])]}
          />
          <Field label={tr("Pourquoi ? (facultatif)")} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Select label={tr("Ce que vous proposez en échange")} value={kind} onChange={setKind} options={Object.entries(KINDS)} />
          {kind !== "none" && <Field label={tr("Décrivez")} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Form>
      )}
    </>
  );
}
