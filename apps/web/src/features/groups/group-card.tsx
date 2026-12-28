import { tr } from "@/lib/i18n";
import { amount, FREQUENCY, shortDay, STATUS } from "@/lib/format";
import type { CarnetGroup, Group } from "@/lib/types";
import { Icon } from "@/components/icons";
import { Ring } from "@/components/person";
import { Avatar } from "@/components/ui";

const RANK: Record<string, number> = { active: 0, draft: 1 };

/** Tontines en cours d'abord, puis en préparation, puis les autres. */
export const byUrgency = (groups: Group[]) => [...groups].sort((a, b) => (RANK[a.status] ?? 2) - (RANK[b.status] ?? 2));

function myTurn(mine?: CarnetGroup) {
  if (!mine?.myTurn) return null;
  if (mine.myTurn.status === "open") return tr("Vous recevez ce tour");
  if (mine.myTurn.status === "completed") return tr("Mon tour : reçu");
  return mine.myTurn.status === "upcoming" ? tr("Mon tour : {1}", shortDay(mine.myTurn.dueDate)) : null;
}

/** Une tontine en une carte basse : où en est le tour, et quand vient le mien ; sinon la mise et le statut. */
export function GroupCard({ group: g, mine, go }: { group: Group; mine?: CarnetGroup; go: (to: string) => void }) {
  const open = mine?.openTurn;
  return (
    <button className="card open line group" onClick={() => go(`g/${g.id}`)}>
      <span className="portrait">
        <Ring value={open?.expectedCount ? (100 * open.confirmedCount) / open.expectedCount : null} tone="active">
          <Avatar name={g.name} letters={1} />
        </Ring>
        {g.myRole === "president" && (
          <span className="mark star" role="img" aria-label={tr("Président(e)")} title={tr("Président(e)")}>
            <Icon name="starFill" size={12} />
          </span>
        )}
      </span>
      <span>
        <b>{g.name}</b>
        <small>{(g.status === "active" && myTurn(mine)) || `${amount(g.contributionAmountMinor, g.currency)} · ${FREQUENCY[g.frequency] ?? g.frequency}`}</small>
      </span>
      {open ? (
        <span className="done">
          <b>{tr("{1} sur {2}", open.confirmedCount, open.expectedCount)}</b>
          <small>{tr("ont payé")}</small>
        </span>
      ) : (
        <span className={`pill ${g.status}`}>{STATUS[g.status] ?? g.status}</span>
      )}
    </button>
  );
}

export function NoGroupYet() {
  return (
    <div className="center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="illustration" src="/seul.svg" alt="" />
      <b>{tr("Vous n'êtes encore dans aucune tontine.")}</b>
      <small>{tr("Seul, épargner prend du temps. Ensemble, chacun reçoit à son tour.")}</small>
    </div>
  );
}
