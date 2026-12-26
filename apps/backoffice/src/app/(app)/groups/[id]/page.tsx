import Link from "next/link";
import { reactivateGroup, removeMember, runAiReview, suspendGroup } from "../../../actions";
import { ReviewTable, type ReviewRow } from "../../ai/review-table";
import { ActionForm } from "@/components/action-form";
import { EventList, type AuditEventRow } from "@/components/event-list";
import { api, CAN, currentStaff } from "@/lib/api";
import { amount, cycleStatus, date, dateTime, frequencyLabels, groupCategory, groupStatus, memberRole, statusBadge } from "@/lib/format";

interface GroupDetail {
  id: string;
  name: string;
  category: string;
  status: string;
  currency: string;
  contributionAmountMinor: number;
  frequency: string;
  startDate: string;
  turnOrderMode: string | null;
  drawSeed: string | null;
  suspendedReason: string | null;
  hasPayments: boolean;
  createdAt: string;
  members: { userId: string; fullName: string; phone: string; role: string; status: string; turnOrder: number | null }[];
  cycles: { cycleNumber: number; dueDate: string; status: string; beneficiary: string; confirmed: number; expected: number }[];
  chain: {
    chainId: string;
    intact: boolean;
    firstInvalidSeq: string | null;
    // Travailleurs : cotisations dans des chaînes privées, une par payeur et par tour (db/024)
    privateChains?: number;
    brokenPrivateChains?: { chainId: string; firstInvalidSeq: string }[];
  };
  events: AuditEventRow[];
  terms: {
    hash: string;
    ready: boolean;
    signedBy: string[];
    missing: { membershipId: string; fullName: string }[];
    allSigned: boolean;
  } | null;
}

const memberStatus: Record<string, string> = { left: "A quitté", removed: "Retiré", invited: "Invité" };

export default async function GroupPage({ params }: PageProps<"/groups/[id]">) {
  const { id } = await params;
  const [g, staff, reviews] = await Promise.all([
    api<GroupDetail>(`/admin/groups/${id}`),
    currentStaff(),
    api<ReviewRow[]>(`/admin/ai/reviews?groupId=${id}`),
  ]);
  const canSuspend = CAN.suspendGroups.includes(staff.role);
  const active = g.members.filter((m) => m.status === "active");
  const removable = active.filter((m) => m.role !== "president");
  // Mêmes règles que l'API (member-removal.service.ts) : dire pourquoi, plutôt que montrer un bouton qui échoue
  const cannotRemove =
    g.status === "suspended"
      ? "Réactivez d'abord la tontine."
      : g.hasPayments
        ? "Des paiements sont déjà déclarés : on ne peut plus retirer un participant. Vous pouvez suspendre la tontine ou bloquer le compte."
        : g.status === "active" && active.length <= 2
          ? "Il ne resterait qu'un seul membre : suspendez plutôt la tontine."
          : removable.length === 0
            ? "Aucun participant à retirer : le président ne peut pas l'être."
            : null;
  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/groups">← Tontines</Link>
          <h1>{g.name}</h1>
          <div className="muted">
            {groupCategory[g.category] ?? g.category} · {amount(g.contributionAmountMinor, g.currency)} ·{" "}
            {frequencyLabels[g.frequency] ?? g.frequency} · premier tour le{" "}
            {date(g.startDate)} · créée le {dateTime(g.createdAt)}
          </div>
        </div>
        <span className={`badge ${statusBadge(g.status)}`}>{groupStatus[g.status] ?? g.status}</span>
      </div>

      {!g.chain.intact && (
        <p className="msg msg-error" style={{ marginBottom: 16 }}>
          {g.chain.firstInvalidSeq
            ? <>Journal de cette tontine INCOHÉRENT à partir de l&apos;événement n°{g.chain.firstInvalidSeq}. </>
            : null}
          {(g.chain.brokenPrivateChains ?? []).map((c) => (
            <span key={c.chainId}>Chaîne privée {c.chainId} INCOHÉRENTE à partir de l&apos;événement n°{c.firstInvalidSeq}. </span>
          ))}
          À traiter en priorité.
        </p>
      )}

      <div className="cols">
        <div>
          {g.terms && (
            <div className="card">
              <h2>
                Signature du règlement{" "}
                <span className={`badge ${g.terms.allSigned ? "badge-ok" : "badge-warn"}`}>
                  {g.terms.ready ? `${active.length - g.terms.missing.length}/${active.length} signé(s)` : "ordre des tours à fixer"}
                </span>
              </h2>
              <p className="muted" style={{ marginTop: 0 }}>
                Chaque membre signe le règlement (montant, date, ordre des tours) avant le démarrage. Un changement annule les
                signatures. Empreinte : <span className="mono">{g.terms.hash.slice(0, 16)}…</span>
              </p>
              {g.terms.ready && g.terms.missing.length > 0 && (
                <p>
                  <strong>En attente :</strong> {g.terms.missing.map((m) => m.fullName).join(", ")}
                </p>
              )}
            </div>
          )}
          <div className="card">
            <h2>Tours</h2>
            {g.cycles.length === 0 ? (
              <p className="muted">Pas encore démarrée.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Tour</th>
                    <th>Bénéficiaire</th>
                    <th>Échéance</th>
                    <th>Confirmés</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {g.cycles.map((c) => (
                    <tr key={c.cycleNumber}>
                      <td>{c.cycleNumber}</td>
                      <td>{c.beneficiary}</td>
                      <td>{date(c.dueDate)}</td>
                      <td>
                        {c.confirmed} / {c.expected}
                      </td>
                      <td>
                        <span className={`badge ${c.status === "completed" ? "badge-ok" : ""}`}>{cycleStatus[c.status] ?? c.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <h2>Membres</h2>
            <table>
              <tbody>
                {g.members.map((m) => (
                  <tr key={m.userId}>
                    <td>{m.turnOrder ?? "—"}</td>
                    <td>
                      <Link href={`/users/${m.userId}`}>{m.fullName}</Link>
                    </td>
                    <td className="mono">{m.phone}</td>
                    <td>{memberRole[m.role] ?? m.role}</td>
                    <td>{m.status === "active" ? "" : <span className="badge badge-warn">{memberStatus[m.status] ?? m.status}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted" style={{ marginTop: 10 }}>
              Ordre des tours :{" "}
              {g.turnOrderMode === "draw"
                ? `tiré au sort (graine ${g.drawSeed?.slice(0, 16)}…)`
                : g.turnOrderMode === "chosen"
                  ? `choisi par le président${g.drawSeed ? " (un tirage avait eu lieu avant)" : ""}`
                  : "pas encore fixé"}
            </p>
          </div>

          <div className="card">
            <h2>Journal de la tontine (50 derniers événements)</h2>
            <p className="muted">
              Chaîne {g.chain.intact ? "intacte" : "INCOHÉRENTE"} · {g.chain.chainId}
              {g.chain.privateChains ? ` · ${g.chain.privateChains} chaîne(s) privée(s) de cotisations` : ""}
            </p>
            <EventList events={g.events} />
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Analyse IA</h2>
            <p className="muted">
              Cherche les anomalies dans les cotisations, les litiges et les avis de cette tontine (données
              pseudonymisées). Des pistes à vérifier, jamais une décision.
            </p>
            {CAN.supportMembers.includes(staff.role) && (
              <ActionForm submitLabel="Analyser cette tontine" action={runAiReview.bind(null, g.id)} />
            )}
            <ReviewTable reviews={reviews.slice(0, 5)} />
          </div>

          {CAN.removeMembers.includes(staff.role) && (g.status === "draft" || g.status === "active" || g.status === "suspended") && (
            <div className="card">
              <h2>Retirer un participant</h2>
              {cannotRemove ? (
                <p className="muted">{cannotRemove}</p>
              ) : (
                <>
                  <p className="muted">
                    Son compte et ses autres tontines ne changent pas.{" "}
                    {g.status === "active"
                      ? "Son tour est annulé, les dates des autres restent les mêmes, et chaque tour rapporte une cotisation de moins."
                      : "Le président devra refaire l'ordre des tours, et chacun signera de nouveau."}
                  </p>
                  <ActionForm
                    submitLabel="Retirer de la tontine"
                    tone="danger"
                    confirm="Retirer ce participant de la tontine ? Il ne pourra pas y revenir, et recevra un SMS avec le motif."
                    action={removeMember.bind(null, g.id)}
                  >
                    <label>
                      Participant
                      <select name="userId" required defaultValue="">
                        <option value="" disabled>
                          Choisir…
                        </option>
                        {removable.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.fullName} · {m.phone}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Motif (envoyé à la personne et visible du groupe)
                      <textarea name="reason" required minLength={5} maxLength={500} />
                    </label>
                  </ActionForm>
                </>
              )}
            </div>
          )}

          <div className="card">
            <h2>Suspension</h2>
            {g.status === "suspended" && g.suspendedReason && (
              <p className="notice">
                <strong>Motif :</strong> {g.suspendedReason}
              </p>
            )}
            {!canSuspend && <p className="muted">Votre rôle ne permet pas de suspendre une tontine.</p>}
            {canSuspend && g.status === "suspended" && (
              <ActionForm submitLabel="Réactiver la tontine" tone="secondary" action={reactivateGroup.bind(null, g.id)} />
            )}
            {canSuspend && (g.status === "active" || g.status === "draft") && (
              <ActionForm
                submitLabel="Suspendre la tontine"
                tone="danger"
                confirm="Suspendre cette tontine ? Plus aucune déclaration ni rappel tant qu'elle est suspendue. Les membres verront la suspension dans leur historique."
                action={suspendGroup.bind(null, g.id)}
              >
                <label>
                  Motif (obligatoire, visible des membres)
                  <textarea name="reason" required minLength={5} />
                </label>
              </ActionForm>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
