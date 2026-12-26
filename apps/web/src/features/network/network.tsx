"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { Proposal } from "@/lib/invitations";
import type { Group, Network, OtherTontine } from "@/lib/types";
import { ScorePill } from "@/features/scores/scores";
import { Action, Select, Status, useLoad } from "@/components/ui-extra";

const decideLink = (id: string, decision: string) => api(`/network/links/${id}/decision`, { decision });
const decideMember = (id: string, decision: string) => api(`/network/recommendations/${id}/decision`, { decision });

/** Tontines crédibles connectées à la mienne (spec/reseau.md). Les membres les voient ; le président les gère. */
export function NetworkScreen({ groupId }: { groupId: string }) {
  const group = useLoad<Group>(`/groups/${groupId}`);
  const { data: n, error, reload } = useLoad<Network>(`/groups/${groupId}/network`);
  if (!n || !group.data) return <Status error={error ?? group.error} reload={() => Promise.all([reload(), group.reload()])} />;
  const g = group.data;
  const president = g.myRole === "president";
  const then = (action: () => Promise<unknown>) => async () => {
    await action();
    await reload();
  };
  return (
    <>
      <h1>{tr("Tontines connectées")}</h1>
      <a className="link" href={`#g/${g.id}`}>
        {g.name}
      </a>
      <p>{tr("Votre tontine se connecte à d'autres tontines crédibles : pour se parler, acheter ensemble et se recommander des membres. Aucun argent ne passe d'une tontine à l'autre.")}</p>
      <p>
        <ScorePill s={n} />
      </p>
      {error && <Status error={error} reload={reload} />}
      {!n.credible && <p>{tr("Il faut un score de {1} ou plus. Payez à temps : le score monte à chaque cotisation confirmée.", n.minScore)}</p>}
      {president && (n.credible || n.visible) && (
        <div className="card">
          <b>{n.visible ? tr("Visible des autres présidents") : tr("Pas visible des autres présidents")}</b>
          <p>{tr("Ils voient seulement son nom, son score et le nombre de membres.")}</p>
          <Action
            secondary={n.visible}
            label={n.visible ? tr("Cacher ma tontine") : tr("Rendre ma tontine visible")}
            run={then(() => api(`/groups/${g.id}/network/visibility`, { visible: !n.visible }, "PUT"))}
          />
        </div>
      )}

      {n.incoming.length > 0 && <h2>{tr("Demandes reçues")}</h2>}
      {n.incoming.map((o) => (
        <Tontine key={o.linkId} o={o}>
          <p>{tr("Si vous acceptez, l'autre président verra votre nom et votre numéro.")}</p>
          <Action label={tr("Accepter")} run={then(() => decideLink(o.linkId, "accept"))} />
          <Action secondary label={tr("Refuser")} run={then(() => decideLink(o.linkId, "decline"))} />
        </Tontine>
      ))}

      {n.offers.length > 0 && <h2>{tr("Achats proposés par d'autres tontines")}</h2>}
      {n.offers.map((o) => (
        <div className="card" key={o.id}>
          <h3>{o.title}</h3>
          <small>
            {o.tontine} · {dateTime(o.endsAt)}
          </small>
          <a className="link" href={`#o/${o.offerId}`}>
            {tr("Voir l'offre")}
          </a>
          <Action label={tr("Proposer à mes membres")} run={then(() => api(`/offers/${o.offerId}/shares`, { channel: "group", groupId: g.id }))} />
          <Action secondary label={tr("Non merci")} run={then(() => api(`/network/offers/${o.id}/dismiss`, {}))} />
        </div>
      ))}

      {n.recommendations.length > 0 && <h2>{tr("Membres recommandés")}</h2>}
      {n.recommendations.map((r) => (
        <div className="card" key={r.id}>
          <h3>{r.fullName}</h3>
          <ScorePill s={r} />
          <p>{tr("Recommandé par « {1} »", r.tontine)}</p>
          <Action label={tr("Accepter")} run={then(() => decideMember(r.id, "approve"))} />
          <Action secondary label={tr("Refuser")} run={then(() => decideMember(r.id, "decline"))} />
        </div>
      ))}

      <h2>{tr("Connectées")}</h2>
      {n.connected.length === 0 && <p>{tr("Aucune tontine connectée pour l'instant.")}</p>}
      {n.connected.map((o) => (
        <Tontine key={o.linkId} o={o}>
          {o.president && (
            <p>
              {tr("Président(e) : {1}", o.president.fullName)} · <a className="link" href={`tel:${o.president.phone}`}>{o.president.phone}</a>
            </p>
          )}
          {president && <Together o={o} group={g} reload={reload} />}
        </Tontine>
      ))}

      {n.outgoing.length > 0 && <h2>{tr("Demandes envoyées")}</h2>}
      {n.outgoing.map((o) => (
        <Tontine key={o.linkId} o={o}>
          <Action secondary label={tr("Annuler la demande")} run={then(() => decideLink(o.linkId, "cancel"))} />
        </Tontine>
      ))}

      {president && n.credible && n.visible && <Discover key={n.outgoing.length + n.connected.length} groupId={g.id} changed={reload} />}

      {n.sentRecommendations.length > 0 && <h2>{tr("Mes recommandations")}</h2>}
      {n.sentRecommendations.map((r) => (
        <p key={r.id}>
          <b>
            {r.fullName} → {r.tontine}
          </b>{" "}
          <small>{r.status === "joined" ? tr("A rejoint la tontine") : r.status === "declined" ? tr("N'a pas abouti") : tr("En attente")}</small>
        </p>
      ))}
      <p>
        <small>{tr("Le score n'est pas une garantie de Mchango : parlez-vous avant de vous engager.")}</small>
      </p>
    </>
  );
}

function Tontine({ o, children }: { o: OtherTontine; children?: React.ReactNode }) {
  return (
    <div className="card">
      <h3>{o.name}</h3>
      <ScorePill s={o} />
      <small>{tr("{1} membres", o.memberCount)}</small>
      {children}
    </div>
  );
}

function Discover({ groupId, changed }: { groupId: string; changed: () => Promise<void> }) {
  const { data, error, reload } = useLoad<(OtherTontine & { id: string })[]>(`/groups/${groupId}/network/tontines`);
  return (
    <>
      <h2>{tr("Trouver des tontines")}</h2>
      {(!data || error) && <Status error={error} reload={reload} />}
      {data?.length === 0 && <p>{tr("Aucune autre tontine visible pour l'instant.")}</p>}
      {data?.map((o) => (
        <Tontine key={o.id} o={o}>
          <p>{tr("S'il accepte, l'autre président verra votre nom et votre numéro.")}</p>
          <Action
            label={tr("Se connecter")}
            run={async () => {
              await api(`/groups/${groupId}/network/links`, { tontineId: o.id });
              await changed();
            }}
          />
        </Tontine>
      ))}
    </>
  );
}

/** Ce que deux tontines connectées font ensemble : acheter, se recommander un membre. */
function Together({ o, group, reload }: { o: Network["connected"][number]; group: Group; reload: () => Promise<void> }) {
  const proposals = useLoad<Proposal[]>(`/groups/${group.id}/proposals`).data?.filter((p) => p.status === "open") ?? [];
  const [offer, setOffer] = useState("");
  const [member, setMember] = useState("");
  const [done, setDone] = useState(false);
  const members = group.members.filter((m) => m.role !== "president");
  return (
    <>
      <h3>{tr("Proposer un achat")}</h3>
      {proposals.length === 0 ? (
        <p>{tr("Proposez d'abord une offre à votre tontine, puis choisissez-la ici.")}</p>
      ) : (
        <>
          <Select label={tr("Offre")} value={offer} onChange={setOffer} options={[["", tr("Choisir…")], ...proposals.map((p): [string, string] => [p.offerId, p.title])]} />
          {offer && (
            <Action
              label={tr("Proposer un achat")}
              run={async () => {
                await api(`/network/links/${o.linkId}/offers`, { offerId: offer });
                setOffer("");
                setDone(true);
              }}
            />
          )}
          {done && <p role="status">{tr("Proposé à {1}.", o.name)}</p>}
        </>
      )}
      {(o.freeSeats ?? 0) > 0 && (
        <>
          <h3>{tr("Recommander un membre")}</h3>
          <p>{tr("Choisissez le membre. Il devra d'abord dire oui : son nom n'est pas montré avant.")}</p>
          <Select label={tr("Membre")} value={member} onChange={setMember} options={[["", tr("Choisir…")], ...members.map((m): [string, string] => [m.membershipId, m.fullName])]} />
          {member && (
            <Action
              label={tr("Recommander un membre")}
              run={async () => {
                await api(`/network/links/${o.linkId}/recommendations`, { membershipId: member });
                setMember("");
                await reload();
              }}
            />
          )}
        </>
      )}
      <Action
        secondary
        label={tr("Mettre fin à la connexion")}
        run={async () => {
          if (!window.confirm(tr("Mettre fin à la connexion avec « {1} » ?", o.name))) return;
          await decideLink(o.linkId, "end");
          await reload();
        }}
      />
    </>
  );
}
