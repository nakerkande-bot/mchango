"use client";

import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { amount, date, FREQUENCY, STATUS } from "@/lib/format";
import { loadMyPhoto, useMyPhoto, usePostponed } from "@/lib/photos";
import type { Group } from "@/lib/types";
import { CreateGroup, JoinGroup } from "@/features/groups/create-join";
import { Approvals } from "@/features/auth/approvals";
import { AttestationScreen } from "@/features/attestations/attestation";
import { BiometricSetting } from "@/features/auth/biometric";
import { type Carnet, CarnetScreen, Totals } from "@/features/carnet/carnet";
import { ToVerify, ToVerifyBanner, useToVerifyCount } from "@/features/cycles/to-verify";
import { Feedback } from "@/features/feedback/feedback";
import { GroupScreen } from "@/features/groups/group";
import { HistoryScreen } from "@/features/history/history";
import { Icon } from "@/components/icons";
import { Invitations } from "@/features/purchases/invitations";
import { Listen } from "@/components/listen";
import { Merchant } from "@/features/purchases/merchant";
import { NetworkScreen } from "@/features/network/network";
import { Offers, OfferScreen, Orders } from "@/features/purchases/offers";
import { PhotoScreen } from "@/features/profile/photo";
import { ReceiptScreen } from "@/features/receipts/receipt";
import { Recommendations } from "@/features/network/recommendations";
import { Avatar, Brand, firstName, Languages } from "@/components/ui";
import { Status, useLoad } from "@/components/ui-extra";

const RANK: Record<string, number> = { active: 0, draft: 1 };

/** L'écran courant est dans l'adresse (#…) : le bouton « retour » du téléphone fonctionne. */
function useRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const read = () => setRoute(window.location.hash.slice(1));
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return [route, (to: string) => (window.location.hash = to)] as const;
}

export function Home(props: { name: string; userId: string; lock: () => void; signOut: () => void }) {
  const [route, go] = useRoute();
  const open = (id: string) => go(`g/${id}`);
  const photo = useMyPhoto();
  const postponed = usePostponed();
  useEffect(() => void loadMyPhoto(), []);
  // Chaque participant a sa photo : on la demande à l'ouverture (spec/photos.md)
  if (photo === null && !postponed) return <PhotoScreen name={props.name} first />;
  return (
    <>
      {route && (
        <header>
          <button className="link back" onClick={() => go("")}>
            <Icon name="back" size={20} />
            {tr("Accueil")}
          </button>
          <Lock lock={props.lock} />
        </header>
      )}
      {route === "new" ? (
        <CreateGroup open={open} />
      ) : route === "join" ? (
        <JoinGroup open={open} />
      ) : route === "offers" ? (
        <Offers go={go} />
      ) : route === "orders" ? (
        <Orders go={go} />
      ) : route.startsWith("o/") ? (
        <OfferScreen key={route} id={route.slice(2)} name={props.name} go={go} />
      ) : route.startsWith("m/") ? (
        <Merchant key={route} id={route.slice(2)} go={go} />
      ) : route === "verify" ? (
        <ToVerify go={go} />
      ) : route === "attestation" ? (
        <AttestationScreen />
      ) : route === "photo" ? (
        <PhotoScreen name={props.name} done={() => go("")} />
      ) : route === "feedback" ? (
        <Feedback />
      ) : route === "carnet" ? (
        <CarnetScreen go={go} />
      ) : route.startsWith("r/") ? (
        <ReceiptScreen key={route} id={route.slice(2)} />
      ) : route.startsWith("h/") ? (
        <HistoryScreen key={route} groupId={route.slice(2)} />
      ) : route.startsWith("n/") ? (
        <NetworkScreen key={route} groupId={route.slice(2)} />
      ) : route.startsWith("g/") ? (
        <GroupScreen key={route} id={route.split("/")[1]} turn={Number(route.split("/")[2]) || undefined} userId={props.userId} />
      ) : (
        <Groups name={props.name} go={go} lock={props.lock} signOut={props.signOut} />
      )}
    </>
  );
}

function Lock({ lock }: { lock: () => void }) {
  return (
    <button className="round" onClick={lock} aria-label={tr("Verrouiller")} title={tr("Verrouiller")}>
      <Icon name="lock" />
    </button>
  );
}

function Groups({ name, go, lock, signOut }: { name: string; go: (to: string) => void; lock: () => void; signOut: () => void }) {
  const { data, error, reload } = useLoad<Group[]>("/groups");
  const shops = useLoad<{ id: string; name: string }[]>("/me/merchants");
  const carnet = useLoad<Carnet>("/me/carnet").data;
  const waiting = useToVerifyCount();
  const photo = useMyPhoto();
  const [filter, setFilter] = useState<string | null>(null);
  const next = carnet?.upcoming[0];
  const groups = data && [...data].sort((a, b) => (RANK[a.status] ?? 2) - (RANK[b.status] ?? 2));
  const statuses = [...new Set(groups?.map((g) => g.status))];
  // Un filtre dont le statut n'existe plus (tontine démarrée depuis) ne cache rien
  const filterable = (groups?.length ?? 0) > 3 && statuses.length > 1;
  const shown = filterable && filter && statuses.includes(filter) ? groups?.filter((g) => g.status === filter) : groups;
  const hello = tr("Bonjour {1}", firstName(name));
  const sum = next && amount(next.amountMinor, next.currency);
  const todo = next && (next.kind === "pay" ? tr("Payer {1} à {2}", sum, next.counterpart) : tr("Mon tour : je reçois {1}", sum));
  return (
    <>
      <header>
        <button className={`me ${photo === null ? "missing" : ""}`} onClick={() => go("photo")} aria-label={tr("Ma photo")} title={tr("Ma photo")}>
          <Avatar name={name} photo={photo} />
          {photo === null && <Icon name="camera" size={14} />}
        </button>
        <div className="hello">
          <h1>{hello}</h1>
          {groups && (
            <small>
              {groups.length ? tr("Tontines : {1} · en cours : {2}", groups.length, groups.filter((g) => g.status === "active").length) : tr("Rejoignez ou créez votre première tontine.")}
            </small>
          )}
        </div>
        <Listen round parts={[hello, todo, next && tr("le {1}", date(next.dueDate))]} />
        <Lock lock={lock} />
      </header>
      {next && (
        <section className="hero">
          <div className="line">
            <span className="bubble">
              <Icon name={next.kind === "pay" ? "pay" : "receive"} />
            </span>
            <div>
              <small>{next.kind === "pay" ? tr("À payer à {1}", next.counterpart) : tr("Mon tour de recevoir")}</small>
              <b className="sum">{sum}</b>
              <small>
                {next.groupName} · {next.late ? tr("en retard depuis le {1}", date(next.dueDate)) : tr("le {1}", date(next.dueDate)).replace(" ", "\u00a0")}
              </small>
            </div>
          </div>
          <button className="primary" onClick={() => go(`g/${next.groupId}`)}>
            {tr("Voir le tour")}
          </button>
        </section>
      )}
      {!!waiting && <ToVerifyBanner count={waiting} go={go} />}
      <Approvals />
      <Recommendations go={go} />
      {data && <Invitations groups={data} go={go} />}
      <nav className="shortcuts">
        <button onClick={() => go("join")} aria-label={`${tr("Rejoindre")}, ${tr("avec un code")}`}>
          <span className="bubble">
            <Icon name="join" />
          </span>
          {tr("Rejoindre")}
        </button>
        <button onClick={() => go("new")} aria-label={`${tr("Créer")}, ${tr("une tontine")}`}>
          <span className="bubble">
            <Icon name="plus" />
          </span>
          {tr("Créer")}
        </button>
        {/* Toujours là, même quand rien n'attend */}
        <button
          onClick={() => go("verify")}
          aria-label={`${tr("À vérifier")}, ${waiting === 0 ? tr("Aucun paiement n'attend votre réponse.") : tr("Voir les paiements qui attendent votre réponse")}`}
        >
          <span className="bubble">
            <Icon name="verify" />
            {!!waiting && <span className="count">{waiting}</span>}
          </span>
          {tr("À vérifier")}
        </button>
        <button className="gold" onClick={() => go("offers")} aria-label={`${tr("Achats groupés")}, ${tr("Avec ton groupe, achète moins cher.")}`}>
          <span className="bubble">
            <Icon name="basket" />
          </span>
          {tr("Achats groupés")}
        </button>
      </nav>
      {shops.data?.map((m) => (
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
      {carnet && carnet.groups.length > 0 && (
        <>
          <div className="heading">
            <h2>{tr("Mon carnet")}</h2>
            <button className="link" onClick={() => go("carnet")}>
              {tr("Tout voir")}
            </button>
          </div>
          <Totals totals={carnet.totals} />
        </>
      )}
      <h2>{tr("Mes tontines")}</h2>
      {!groups && <Status error={error} reload={reload} />}
      {groups?.length === 0 && (
        <div className="center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="illustration" src="/seul.svg" alt="" />
          <b>{tr("Vous n'êtes encore dans aucune tontine.")}</b>
          <small>{tr("Seul, épargner prend du temps. Ensemble, chacun reçoit à son tour.")}</small>
        </div>
      )}
      {/* Le tri n'aide qu'à partir de quatre tontines : avant, on les voit toutes d'un coup d'œil */}
      {filterable && (
        <div className="filters">
          {[null, ...statuses].map((s) => (
            <button key={s ?? "all"} aria-pressed={(shown === groups ? null : filter) === s} onClick={() => setFilter(s)}>
              {s === null ? tr("Toutes") : (STATUS[s] ?? s)}
            </button>
          ))}
        </div>
      )}
      {shown?.map((g) => (
        <button className="card open line group" key={g.id} onClick={() => go(`g/${g.id}`)}>
          <span className="portrait">
            <Avatar name={g.name} letters={1} />
            {g.myRole === "president" && (
              <span className="mark star" role="img" aria-label={tr("Président(e)")} title={tr("Président(e)")}>
                <Icon name="starFill" size={12} />
              </span>
            )}
          </span>
          <span>
            <span className="title">
              <b>{g.name}</b>
              <span className={`pill ${g.status}`}>{STATUS[g.status] ?? g.status}</span>
            </span>
            <small>
              {amount(g.contributionAmountMinor, g.currency)} · {FREQUENCY[g.frequency] ?? g.frequency}
            </small>
          </span>
          <Icon name="chevron" size={18} />
        </button>
      ))}
      <div className="settings">
        <Languages saved />
        <BiometricSetting />
        <button className="link" onClick={() => go("attestation")}>
          <Icon name="badge" />
          {tr("Attestation de régularité")}
        </button>
        <button className="link" onClick={() => go("feedback")}>
          <Icon name="star" />
          {tr("Donner mon avis")}
        </button>
        <button className="link" onClick={signOut}>
          <Icon name="leave" />
          {tr("Se déconnecter de ce navigateur")}
        </button>
      </div>
      <footer>
        <Brand />
      </footer>
    </>
  );
}
