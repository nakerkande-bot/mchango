"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { Action } from "@/components/ui-extra";

/** Président : un code d'invitation, à dire ou à envoyer sur WhatsApp. */
export function Invite({ groupId }: { groupId: string }) {
  const [invite, setInvite] = useState<{ code: string; shareText: string } | null>(null);
  if (!invite) return <Action secondary label={tr("Inviter des membres")} run={async () => setInvite(await api(`/groups/${groupId}/invitations`, {}))} />;
  return (
    <div className="card">
      <p className="code">{invite.code}</p>
      <p>{invite.shareText}</p>
      <a className="link" href={`https://wa.me/?text=${encodeURIComponent(invite.shareText)}`} target="_blank" rel="noreferrer">
        {tr("Envoyer sur WhatsApp")}
      </a>
    </div>
  );
}
