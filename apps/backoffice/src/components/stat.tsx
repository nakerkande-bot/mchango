import Link from "next/link";
import { Icon, type IconName } from "./icons";

export type Tone = "warn" | "alert" | "info" | undefined;

/** Case de chiffre : un libellé, une valeur, un lien facultatif vers la liste correspondante. */
export function Stat({
  label,
  value,
  icon,
  tone,
  href,
  hint,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  tone?: Tone;
  href?: string;
  hint?: string;
}) {
  const card = (
    <div className={`stat ${tone ?? ""}`}>
      <div className="stat-top">
        <span className="stat-icon">
          <Icon name={icon} size={18} />
        </span>
        <span className="label">{label}</span>
      </div>
      <div className="value">{value}</div>
      {hint && <div className="muted" style={{ marginTop: 4, fontSize: 13 }}>{hint}</div>}
    </div>
  );
  return href ? (
    <Link className="stat-link" href={href}>
      {card}
    </Link>
  ) : (
    card
  );
}

/** Orange dès qu'il y a quelque chose, rouge au-delà du seuil, neutre à zéro. */
export function toneFor(n: number | null, alertAbove = Infinity): Tone {
  if (n === null || n <= 0) return undefined;
  return n > alertAbove ? "alert" : "warn";
}
