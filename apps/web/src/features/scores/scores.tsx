"use client";

import { tr } from "@/lib/i18n";
import type { Group, GroupScores, Member, Score } from "@/lib/types";
import { Invite } from "@/features/groups/invite";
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

/** `s` manque quand je n'ai pas le droit de voir le score de cette personne. */
function MemberScore({ m, s, showPhone }: { m: Member; s?: Score; showPhone: boolean }) {
  const style = s ? look(s).style : "closed";
  return (
    <PersonCard
      name={m.fullName}
      photo={m.photo}
      value={s?.score}
      tone={style}
      details={[[m.role === "president" && tr("Président(e)"), m.turnOrder && tr("Tour {1}", m.turnOrder)].filter(Boolean).join(" · "), showPhone && m.phone]}
      pill={s && <ScorePill s={s} withValue={false} />}
      aside={
        typeof s?.score === "number" && (
          <span className={`value ${style}`}>
            <b>{s.score}</b>
            <small>/ 100</small>
          </span>
        )
      }
    />
  );
}

/**
 * Onglet « Membres » : chaque personne une seule fois, avec son tour, son rôle et son score
 * (spec/scores.md), sous le score de la tontine.
 */
export function Members({ group }: { group: Group }) {
  const { data, error, reload } = useLoad<GroupScores>(`/groups/${group.id}/scores`);
  const draft = group.status === "draft";
  const members = [...group.members].sort((x, y) => (x.turnOrder ?? 999) - (y.turnOrder ?? 999));
  return (
    <>
      {/* En préparation, un score « Nouveau » n'apprend rien */}
      {data && (!draft || data.tontine.score !== null) && (
        <section className="hero score">
          <Ring value={data.tontine.score} tone="">{data.tontine.score === null ? <Icon name="plant" size={40} /> : <b>{data.tontine.score}</b>}</Ring>
          <div>
            <small>{tr("Toute la tontine")}</small>
            <h2>{look(data.tontine).label}</h2>
            {data.tontine.score === null && <small>{tr("Le score apparaît après 3 cotisations.")}</small>}
          </div>
        </section>
      )}
      {error && <Status error={error} reload={reload} />}
      <h2>{draft ? tr("Membres ({1} sur {2})", group.members.length, group.maxMembers) : tr("Membres : {1}", group.members.length)}</h2>
      {members.map((m) => (
        <MemberScore key={m.membershipId} m={m} s={data?.members.find((x) => x.membershipId === m.membershipId)} showPhone={draft} />
      ))}
      {draft && group.myRole === "president" && <Invite groupId={group.id} />}
      {data && (
        <>
          {data.privateScores && <p>{tr("Seul le président voit le score des autres membres.")}</p>}
          {!draft && (
            <>
              <h2>{tr("Vos cotisations")}</h2>
              <div className="counts">
                <Count icon="checkFill" style="active" n={data.mine.onTime} label={tr("À temps")} />
                <Count icon="clockFill" style="" n={data.mine.late} label={tr("En retard")} />
                <Count icon="missedFill" style="low" n={data.mine.missed} label={tr("Manquées")} />
                <Count icon="rejectedFill" style="low" n={data.mine.rejected} label={tr("Rejetées")} />
              </div>
            </>
          )}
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
