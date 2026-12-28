"use client";

import type { ReactNode } from "react";
import { tr } from "@/lib/i18n";
import { Icon, type IconName } from "./icons";

/** Barre du haut d'une page ouverte depuis une autre : retour, titre, et un bouton éventuel à droite. */
export function TopBar({ title, back, children }: { title?: ReactNode; back: () => void; children?: ReactNode }) {
  return (
    <header className="topbar">
      <button type="button" className="round" onClick={back} aria-label={tr("Retour")} title={tr("Retour")}>
        <Icon name="back" size={20} />
      </button>
      {title && <h1>{title}</h1>}
      {children}
    </header>
  );
}

/** Les cinq pages du menu du bas, dans l'ordre. La clé est l'adresse (#…). */
export const TABS = ["", "groups", "verify", "carnet", "me"] as const;
type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, [IconName, IconName]> = {
  "": ["home", "homeFill"],
  groups: ["groups", "groupsFill"],
  verify: ["badge", "badgeFill"],
  carnet: ["receipt", "receiptFill"],
  me: ["user", "userFill"],
};

/** Menu du bas : toujours au même endroit, avec le nombre de paiements qui attendent ma réponse. */
export function BottomNav({ current, waiting, go }: { current: string; waiting: number; go: (to: string) => void }) {
  const names: Record<Tab, string> = { "": tr("Accueil"), groups: tr("Tontines"), verify: tr("À vérifier"), carnet: tr("Carnet"), me: tr("Moi") };
  const attention = waiting === 1 ? tr("1 paiement attend votre réponse") : tr("{1} paiements attendent votre réponse", waiting);
  return (
    <nav className="dock tabbar">
      {TABS.map((tab) => {
        const counted = tab === "verify" && waiting > 0;
        return (
          <button
            key={tab || "home"}
            type="button"
            aria-current={tab === current ? "page" : undefined}
            aria-label={counted ? `${names[tab]}, ${attention}` : undefined}
            onClick={() => go(tab)}
          >
            <span className="glyph">
              <Icon name={TAB_ICONS[tab][tab === current ? 1 : 0]} />
              {counted && <span className="badge">{waiting}</span>}
            </span>
            {names[tab]}
          </button>
        );
      })}
    </nav>
  );
}

/** Les parties d'une même page. */
export function Tabs({ labels, selected, onSelect }: { labels: string[]; selected: number; onSelect: (i: number) => void }) {
  return (
    <div className="segments" role="tablist">
      {labels.map((label, i) => (
        <button key={i} type="button" role="tab" aria-selected={i === selected} onClick={() => onSelect(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}
