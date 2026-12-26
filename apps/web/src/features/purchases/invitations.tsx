"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { date } from "@/lib/format";
import { tr } from "@/lib/i18n";
import { pickInvitations, type Proposal } from "@/lib/invitations";
import type { Order } from "@/lib/purchases";
import type { Group } from "@/lib/types";
import { Icon } from "@/components/icons";

/** « Maman Neema vous invite à acheter » : les achats proposés à mes groupes, sans les chercher. */
export function Invitations({ groups, go }: { groups: Group[]; go: (to: string) => void }) {
  const [items, setItems] = useState<ReturnType<typeof pickInvitations>>([]);
  useEffect(() => {
    let current = true;
    // Une liste qui échoue n'empêche pas d'afficher l'accueil
    void Promise.all([
      api<Order[]>("/me/orders").catch(() => []),
      Promise.all(groups.map(async (g) => ({ name: g.name, proposals: await api<Proposal[]>(`/groups/${g.id}/proposals`).catch(() => []) }))),
    ]).then(([orders, proposals]) => {
      if (current) setItems(pickInvitations(proposals, orders));
    });
    return () => {
      current = false;
    };
  }, [groups]);
  return items.map((p) => (
    <section className="card invitation" key={p.offerId}>
      <div className="line">
        <Icon name="mail" />
        <b>{tr("{1} vous invite à acheter", p.proposedByName)}</b>
      </div>
      <h2>{p.title}</h2>
      <small>{tr("Groupe : {1} · fin le {2}", p.groupName, date(new Date(p.endsAt).toLocaleDateString("sv-SE")))}</small>
      <button className="primary gold" onClick={() => go(`o/${p.offerId}`)}>
        <Icon name="basket" />
        {tr("Voir et réserver")}
      </button>
    </section>
  ));
}
