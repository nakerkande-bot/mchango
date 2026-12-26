"use client";

import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { Action, useLoad } from "@/components/ui-extra";

interface Request {
  requestId: string;
  fullName: string;
  phone: string;
  groupName: string;
  expiresAt: string;
}

/** Demandes de nouveau PIN que je peux confirmer en tant que garant (spec/pin-reset.md). */
export function Approvals() {
  const { data, reload } = useLoad<Request[]>("/pin-resets/pending");
  const answer = async (id: string, what: "approve" | "reject") => {
    await api(`/pin-resets/${id}/${what}`, {});
    await reload();
  };
  return data?.map((r) => (
    <div className="warning" key={r.requestId}>
      <b>{tr("{1} demande un nouveau PIN", r.fullName)}</b>
      <small>
        {tr("{1} · {2} · avant le {3}", r.phone, r.groupName, dateTime(r.expiresAt))}
      </small>
      <p>
        {tr("Confirmez seulement si vous lui avez parlé de vive voix. Confirmer pour quelqu'un qui a pris son numéro lui donnerait le compte.")}
      </p>
      <Action
        label={tr("Je lui ai parlé, confirmer")}
        run={async () => {
          if (window.confirm(tr("Donner un nouveau PIN à {1} ?", r.fullName))) await answer(r.requestId, "approve");
        }}
      />
      <Action secondary label={tr("Refuser")} run={() => answer(r.requestId, "reject")} />
    </div>
  ));
}
