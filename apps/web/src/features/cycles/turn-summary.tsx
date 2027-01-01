import { tr } from "@/lib/i18n";
import { amount, shortDay } from "@/lib/format";
import type { CycleDetail, Group } from "@/lib/types";
import { Listen } from "@/components/listen";
import { Pill, Ring } from "@/components/person";
import { Avatar } from "@/components/ui";
import { CYCLE, CYCLE_LOOK } from "./looks";

/** En tête d'un tour : la personne qui reçoit, en grand, combien, et où en sont les paiements. */
export function TurnSummary({ group, cycle: c }: { group: Group; cycle: CycleDetail }) {
  const receiver = group.members.find((m) => m.membershipId === c.beneficiaryMembershipId);
  const count = (...statuses: string[]) => c.payers.filter((p) => statuses.includes(p.status)).length;
  const total = c.payers.length;
  const paid = count("confirmed");
  const check = count("declared", "disputed");
  const wait = total - paid - check;
  // Travailleurs : on ne compte pas ce que je n'ai pas le droit de voir
  const hidden = count("private") > 0;
  if (c.status === "cancelled")
    return (
      <section className="summary">
        <p>{tr("Tour {1}", c.cycleNumber)}</p>
        <h2>{CYCLE.cancelled}</h2>
        <p className="warning">{tr("Ce tour est annulé : la personne n'est plus dans la tontine. Personne n'a à payer.")}</p>
      </section>
    );
  const title = tr("Tour {1} · reçoit le {2}", c.cycleNumber, shortDay(c.dueDate));
  const name = c.myMembershipId === c.beneficiaryMembershipId ? tr("Vous recevez ce tour") : (receiver?.fullName ?? "");
  // Le président qui collecte ajoute sa part à la remise : il ne se paie pas lui-même
  const sum = amount(c.remittance?.amountMinor ?? group.contributionAmountMinor * total, group.currency);
  const counts = hidden || !total ? null : tr("Payé : {1} · À vérifier : {2} · En attente : {3}", paid, check, wait);
  const look = CYCLE_LOOK[c.status];
  // Au-delà de 12 personnes, une barre par état : des segments trop fins ne se voient plus
  const parts = [["paid", paid], ["to-check", check], ["wait", wait]] as const;
  const bars = total > 12 ? parts.filter(([, n]) => n > 0) : parts.flatMap(([kind, n]) => Array.from({ length: n }, () => [kind, 1] as const));
  return (
    <section className="summary">
      <div className="who">
        <Ring value={hidden || !total ? 0 : (100 * paid) / total} tone="active">
          <Avatar name={receiver?.fullName ?? ""} photo={receiver?.photo} size="big" />
        </Ring>
        <Listen round parts={[group.name, title, name, sum, counts]} />
      </div>
      <p>{title}</p>
      <h2>{name}</h2>
      <b className="sum">{sum}</b>
      {c.status !== "open" && look && (
        <div>
          <Pill icon={look.icon} tone={look.tone}>
            {CYCLE[c.status]}
          </Pill>
        </div>
      )}
      {counts && (
        <>
          <div className="bars" aria-hidden="true">
            {bars.map(([kind, n], i) => (
              <i key={i} className={kind} style={{ flex: n }} />
            ))}
          </div>
          <small>{counts}</small>
        </>
      )}
    </section>
  );
}
