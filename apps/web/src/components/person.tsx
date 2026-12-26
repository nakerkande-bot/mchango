import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { Avatar } from "./ui";

/** Vert : acquis. Vide : or, en attente. low : rouge, un problème. closed : gris, rien encore. */
export type Tone = "active" | "" | "low" | "closed";

/** Anneau rempli de 0 à 100, autour d'un nombre ou d'une photo. Décoratif : ce qu'il montre est écrit à côté. */
export function Ring({ value, tone, children }: { value: number | null; tone: Tone; children: ReactNode }) {
  return (
    <span className={`ring ${tone}`} style={{ "--score": value ?? 0 } as CSSProperties}>
      {children}
    </span>
  );
}

export function Pill({ icon, tone, children }: { icon: IconName; tone: Tone; children: ReactNode }) {
  return (
    <span className={`pill ${tone}`}>
      <Icon name={icon} size={16} /> {children}
    </span>
  );
}

interface PersonProps {
  /** Nom de la personne sur la photo. */
  name: string;
  photo?: string | null;
  /** Texte en gras, si ce n'est pas simplement le nom. */
  title?: ReactNode;
  value?: number | null;
  tone?: Tone;
  /** Numéro du tour, sur la photo. */
  badge?: ReactNode;
  details?: ReactNode[];
  pill?: ReactNode;
  aside?: ReactNode;
  /** Ce qui se passe maintenant, ou ce qui est ouvert. */
  on?: boolean;
  onClick?: () => void;
  /** Explications et boutons, sur toute la largeur. */
  children?: ReactNode;
}

/**
 * Une personne dans une liste : membre, payeur, bénéficiaire d'un tour ou score.
 * Partout le même dessin : photo dans un anneau, nom, détails, pastille, puis les actions dessous.
 */
export function PersonCard({ name, photo, title, value = null, tone = "active", badge, details = [], pill, aside, on, onClick, children }: PersonProps) {
  const head = (
    <>
      <span className="portrait">
        <Ring value={value} tone={tone}>
          <Avatar name={name} photo={photo} />
        </Ring>
        {badge && <span className={`mark ${tone}`}>{badge}</span>}
      </span>
      <span className="who">
        <b>{title ?? name}</b>
        {details.map((d, i) => d && <small key={i}>{d}</small>)}
        {pill}
      </span>
      {aside}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`card person ${on ? "on" : ""}`} onClick={onClick}>
        {head}
      </button>
    );
  }
  return (
    <div className={`card person ${on ? "on" : ""}`}>
      {head}
      {children && <div className="more">{children}</div>}
    </div>
  );
}
