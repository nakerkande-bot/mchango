"use client";

import { tr } from "@/lib/i18n";
import type { Group, GroupScores, Member, Score } from "@/lib/types";
import { Icon, type IconName } from "@/components/icons";
import { PersonCard, Pill, Ring, type Tone } from "@/components/person";
import { Status, useLoad } from "@/components/ui-extra";

/** Aspect d'un niveau : libellé, icône et couleur. Jamais la couleur seule. */
function look(s: Score): { label: string; icon: IconName; style: Tone } {
  switch (s.level) {
    case "excellent":
      return { label: tr("Très régulier"), icon: "badgeFill", style: "active" };
    case "good":
      return { label: tr("Régulier"), icon: "checkFill", style: "active" };
    case "fair":
      return { label: tr("Assez régulier"), icon: "clockFill", style: "" };
    case "low":
      return { label: tr("À améliorer"), icon: "warningFill", style: "low" };
    default:
      return { label: tr("Nouveau"), icon: "plantFill", style: "" };
  }
}

/** `withValue` ajoute le nombre quand il n'est pas affiché à côté. */
export function ScorePill({ s, withValue = true }: { s: Score; withValue?: boolean }) {
  const { label, icon, style } = look(s);
  return (
    <Pill icon={icon} tone={style}>
      {withValue && s.score !== null ? `${s.score} · ${label}` : label}
    </Pill>
  );
}

function MemberScore({ m, s }: { m: Member; s: Score }) {
  const { style } = look(s);
  return (
    <PersonCard
      name={m.fullName}
      photo={m.photo}
      value={s.score}
      tone={style}
      details={[[m.role === "president" && tr("Président(e)"), m.turnOrder && tr("Tour {1}", m.turnOrder)].filter(Boolean).join(" · ")]}
      pill={<ScorePill s={s} withValue={false} />}
      aside={
        s.score !== null && (
          <span className={`value ${style}`}>
            <b>{s.score}</b>
            <small>/ 100</small>
          </span>
        )
      }
    />
  );
}

/** Score de la tontine et de chaque participant (spec/scores.md). */
/* La page du réseau s'ouvre depuis les scores : c'est le score qui y donne droit. */
export function Scores({ group }: { group: Group }) {
  const { data, error, reload } = useLoad<GroupScores>(`/groups/${group.id}/scores`);
  return (
    <>
      <h2>{tr("Scores")}</h2>
      {(!data || error) && <Status error={error} reload={reload} />}
      {data && (
        <>
          <section className="hero score">
            <Ring value={data.tontine.score} tone="">{data.tontine.score === null ? <Icon name="plant" size={40} /> : <b>{data.tontine.score}</b>}</Ring>
            <div>
              <small>{tr("Toute la tontine")}</small>
              <h2>{look(data.tontine).label}</h2>
              {data.tontine.score === null && <small>{tr("Le score apparaît après 3 cotisations.")}</small>}
            </div>
          </section>
          {group.members.map((m) => {
            const s = data.members.find((x) => x.membershipId === m.membershipId);
            return s && <MemberScore key={m.membershipId} m={m} s={s} />;
          })}
          {data.privateScores && <p>{tr("Seul le président voit le score des autres membres.")}</p>}
          <h3 className="mine">{tr("Vos cotisations")}</h3>
          <div className="counts">
            <Count icon="checkFill" style="active" n={data.mine.onTime} label={tr("À temps")} />
            <Count icon="clockFill" style="" n={data.mine.late} label={tr("En retard")} />
            <Count icon="missedFill" style="low" n={data.mine.missed} label={tr("Manquées")} />
            <Count icon="rejectedFill" style="low" n={data.mine.rejected} label={tr("Rejetées")} />
          </div>
          <details className="rule">
            <summary>
              {tr("Comment le score est calculé")}
              <Icon name="chevron" size={18} />
            </summary>
            <p>{tr("De 0 à 100 : 100 points pour une cotisation à temps, 50 en retard, 0 si elle est manquée ou rejetée. Moins de 3 cotisations : « Nouveau ».")}</p>
          </details>
          <small>{tr("Ce score aide le groupe. Ce n'est ni un score de crédit ni une garantie de Mchango.")}</small>
        </>
      )}
      <a className="secondary network" href={`#n/${group.id}`}>
        <Icon name="network" />
        {tr("Tontines connectées")}
      </a>
    </>
  );
}

function Count({ icon, style, n, label }: { icon: IconName; style: string; n: number; label: string }) {
  return (
    // Zéro : gris, rien à signaler
    <div className={n ? style : "zero"}>
      <Icon name={icon} size={26} />
      <span>
        <b>{n}</b>
        <small>{label}</small>
      </span>
    </div>
  );
}
