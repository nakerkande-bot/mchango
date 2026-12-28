"use client";

import { tr } from "@/lib/i18n";
import { amount, day } from "@/lib/format";
import { useMyPhoto } from "@/lib/photos";
import type { Carnet, CarnetStep, Group } from "@/lib/types";
import { Approvals } from "@/features/auth/approvals";
import { byUrgency, GroupCard, NoGroupYet } from "@/features/groups/group-card";
import { Recommendations } from "@/features/network/recommendations";
import { Invitations } from "@/features/purchases/invitations";
import { Icon } from "@/components/icons";
import { Listen } from "@/components/listen";
import { Avatar } from "@/components/ui";
import { Status, useLoad } from "@/components/ui-extra";

/** L'accueil montre l'essentiel ; toutes les tontines sont dans « Tontines ». */
const SHOWN = 3;

export function Start({ name, go }: { name: string; go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Group[]>("/groups");
  const shops = useLoad<{ id: string; name: string }[]>("/me/merchants").data;
  const carnet = useLoad<Carnet>("/me/carnet").data;
  const photo = useMyPhoto();
  const next = carnet?.upcoming[0];
  const groups = data && byUrgency(data);
  const sum = next && amount(next.amountMinor, next.currency);
  return (
    <>
      <header>
        <button className={`me ${photo === null ? "missing" : ""}`} onClick={() => go("photo")} aria-label={tr("Ma photo")} title={tr("Ma photo")}>
          <Avatar name={name} photo={photo} />
          {photo === null && <Icon name="camera" size={14} />}
        </button>
        <div className="hello">
          <small>{tr("Bonjour")}</small>
          <h1>{name}</h1>
        </div>
        <Listen
          round
          parts={[
            tr("Bonjour {1}", name),
            next && (next.kind === "pay" ? tr("Payer {1} à {2}", sum, next.counterpart) : tr("Mon tour : je reçois {1}", sum)),
            next && when(next),
          ]}
        />
      </header>
      {next && <NextStep step={next} go={go} />}
      <Approvals />
      <Recommendations go={go} />
      {data && <Invitations groups={data} go={go} />}
      <div className="heading">
        <h2>{tr("Mes tontines")}</h2>
        {!!groups?.length && (
          <button className="link" onClick={() => go("groups")}>
            {tr("Tout voir")}
          </button>
        )}
      </div>
      {!groups && <Status error={error} reload={reload} />}
      {groups?.length === 0 && <NoGroupYet />}
      {groups?.slice(0, SHOWN).map((g) => (
        <GroupCard key={g.id} group={g} mine={carnet?.groups.find((c) => c.groupId === g.id)} go={go} />
      ))}
      <div className="shortcuts">
        <button onClick={() => go("join")}>
          <Icon name="join" size={28} />
          {tr("Rejoindre")}
        </button>
        <button onClick={() => go("new")}>
          <Icon name="plus" size={28} />
          {tr("Créer")}
        </button>
        <button className="gold" onClick={() => go("offers")} aria-label={tr("Achats groupés")}>
          <Icon name="basket" size={28} />
          {tr("Achats")}
        </button>
      </div>
      {shops?.map((m) => (
        <button className="card open line" key={m.id} onClick={() => go(`m/${m.id}`)}>
          <span className="bubble">
            <Icon name="shop" />
          </span>
          <span>
            <b>{tr("Ma boutique : {1}", m.name)}</b>
            <small>{tr("Encaisser, remettre, publier une offre")}</small>
          </span>
          <Icon name="chevron" />
        </button>
      ))}
    </>
  );
}

function when(s: CarnetStep) {
  if (s.kind !== "pay") return tr("Je reçois le {1}", day(s.dueDate));
  return s.late ? tr("En retard : à payer depuis le {1}", day(s.dueDate)) : tr("À payer avant le {1}", day(s.dueDate));
}

/** La prochaine chose à faire, en grand : payer qui, ou recevoir combien, et quand. */
function NextStep({ step: s, go }: { step: CarnetStep; go: (to: string) => void }) {
  const pay = s.kind === "pay";
  const turn = `${s.groupId}/${s.cycleNumber}`;
  return (
    <section className="hero">
      <small>{when(s)}</small>
      <b className="sum">{amount(s.amountMinor, s.currency)}</b>
      {pay ? (
        // La photo de qui reçoit : on reconnaît la personne avant de payer
        <div className="line">
          <Avatar name={s.counterpart ?? ""} photo={s.counterpartPhoto} />
          <span>
            <b>{tr("À {1}", s.counterpart)}</b>
            <small>{s.groupName}</small>
          </span>
        </div>
      ) : (
        <small>{s.groupName}</small>
      )}
      <button className="primary" onClick={() => go(pay ? `p/${turn}` : `g/${turn}`)}>
        {pay ? tr("J'ai payé") : tr("Voir le tour")}
      </button>
    </section>
  );
}
