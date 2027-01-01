"use client";

import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { loadMyPhoto, useMyPhoto, usePostponed } from "@/lib/photos";
import type { PaymentToVerify } from "@/lib/types";
import { AttestationScreen } from "@/features/attestations/attestation";
import { CarnetScreen } from "@/features/carnet/carnet";
import { PayScreen } from "@/features/cycles/pay";
import { ToVerify } from "@/features/cycles/to-verify";
import { Feedback } from "@/features/feedback/feedback";
import { CreateGroup } from "@/features/groups/create";
import { GroupScreen } from "@/features/groups/group";
import { JoinGroup } from "@/features/groups/join";
import { HistoryScreen } from "@/features/history/history";
import { NetworkScreen } from "@/features/network/network";
import { PhotoScreen } from "@/features/profile/photo";
import { Merchant } from "@/features/purchases/merchant";
import { Offers, OfferScreen, Orders } from "@/features/purchases/offers";
import { ReceiptScreen } from "@/features/receipts/receipt";
import { BottomNav, TABS, TopBar } from "@/components/bars";
import { useLoad } from "@/components/ui-extra";
import { Me } from "./me";
import { MyGroups } from "./my-groups";
import { Start } from "./start";

const isTab = (route: string) => (TABS as readonly string[]).includes(route);

/** L'écran courant est dans l'adresse (#…) : le bouton « retour » du téléphone fonctionne. */
function useRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const read = () => {
      setRoute(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return [route, (to: string) => (window.location.hash = to)] as const;
}

/** La page d'où l'on vient, pour la flèche « Retour » : la tontine, ou la page du menu ouverte avant. */
function parentOf(route: string, tab: string, group: string) {
  const [kind, id, step] = route.split("/");
  if (kind === "p") return `g/${id}/${step}`;
  if (kind === "h" || kind === "n") return `g/${id}`;
  if (kind === "r") return group;
  if (kind === "o" || kind === "orders") return "offers";
  if (kind === "new" && Number(id) > 1) return Number(id) > 2 ? `new/${Number(id) - 1}` : "new";
  return tab;
}

export function Home(props: { name: string; userId: string; lock: () => void; signOut: () => void }) {
  const [route, go] = useRoute();
  const photo = useMyPhoto();
  const postponed = usePostponed();
  const waiting = useLoad<PaymentToVerify[]>("/me/payments-to-verify");
  const { reload } = waiting;
  const tab = useRef("");
  const group = useRef("");
  useEffect(() => void loadMyPhoto(), []);
  // Le nombre du menu suit chaque réponse donnée ailleurs dans l'app
  useEffect(() => {
    if (isTab(route)) tab.current = route;
    if (route.startsWith("g/")) group.current = route;
    void reload();
  }, [route, reload]);
  // Chaque participant a sa photo : on la demande à l'ouverture (spec/photos.md)
  if (photo === null && !postponed) return <PhotoScreen name={props.name} first />;

  if (isTab(route))
    return (
      <div className="screen">
        <div className="body">
          {route === "groups" ? (
            <MyGroups go={go} />
          ) : route === "verify" ? (
            <ToVerify list={waiting} go={go} />
          ) : route === "carnet" ? (
            <CarnetScreen go={go} />
          ) : route === "me" ? (
            <Me name={props.name} go={go} lock={props.lock} signOut={props.signOut} />
          ) : (
            <Start name={props.name} go={go} />
          )}
        </div>
        <BottomNav current={route} waiting={waiting.data?.length ?? 0} go={go} />
      </div>
    );

  const back = () => go(parentOf(route, tab.current, group.current));
  const [kind, id, number] = route.split("/");
  // Ces pages ont leur propre titre dans la barre du haut
  if (kind === "g") return <GroupScreen key={id} id={id} turn={Number(number) || undefined} userId={props.userId} back={back} go={go} />;
  if (kind === "p") return <PayScreen key={route} groupId={id} number={Number(number)} back={back} />;
  if (kind === "new") return <CreateGroup asked={Number(id) || 1} back={back} go={go} />;
  return (
    <>
      <TopBar back={back} />
      {kind === "join" ? (
        <JoinGroup open={(g) => go(`g/${g}`)} />
      ) : kind === "offers" ? (
        <Offers go={go} />
      ) : kind === "orders" ? (
        <Orders go={go} />
      ) : kind === "o" ? (
        <OfferScreen key={route} id={id} name={props.name} go={go} />
      ) : kind === "m" ? (
        <Merchant key={route} id={id} go={go} />
      ) : kind === "attestation" ? (
        <AttestationScreen />
      ) : kind === "photo" ? (
        <PhotoScreen name={props.name} done={back} />
      ) : kind === "feedback" ? (
        <Feedback />
      ) : kind === "r" ? (
        <ReceiptScreen key={route} id={id} remittance={number === "remise"} />
      ) : kind === "h" ? (
        <HistoryScreen key={route} groupId={id} />
      ) : kind === "n" ? (
        <NetworkScreen key={route} groupId={id} />
      ) : (
        <p>{tr("Cette page n'existe pas.")}</p>
      )}
    </>
  );
}
