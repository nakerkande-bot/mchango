"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Group } from "@/lib/types";
import { Icon } from "@/components/icons";
import { Form } from "@/components/ui";
import { Select, useLoad } from "@/components/ui-extra";

/** « Donner mon avis » : sur Mchango ou sur une de mes tontines. */
export function Feedback() {
  const groups = useLoad<Group[]>("/groups");
  const [group, setGroup] = useState("");
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <p className="warning ok">{tr("Merci ! Votre avis a été envoyé à l'équipe Mchango.")}</p>;
  return (
    <Form
      submit={tr("Envoyer")}
      action={async () => {
        if (body.trim().length < 3) throw new Error(tr("Écrivez votre avis."));
        await api("/feedback", { body: body.trim(), groupId: group || undefined, rating: rating || undefined });
        setSent(true);
      }}
    >
      <h1>{tr("Donner mon avis")}</h1>
      <p>{tr("Qu'est-ce qui marche bien ? Qu'est-ce qui pose problème ? L'équipe lit chaque avis.")}</p>
      <Select label={tr("À propos de")} value={group} onChange={setGroup} options={[["", tr("Mchango en général")], ...(groups.data ?? []).map((g) => [g.id, g.name] as [string, string])]} />
      <span>{tr("Votre note (facultatif)")}</span>
      <div className="stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} aria-label={`${n} / 5`} aria-pressed={rating >= n} onClick={() => setRating(rating === n ? 0 : n)}>
            <Icon name={rating >= n ? "starFill" : "star"} size={34} />
          </button>
        ))}
      </div>
      <label className="field">
        <span>{tr("Votre avis")}</span>
        <textarea rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <p>{tr("N'écrivez jamais votre PIN ni un code reçu par SMS.")}</p>
    </Form>
  );
}
