import Link from "next/link";
import { addMerchantMember, removeMerchantMember, setCommission, setMerchantStatus } from "../../../actions";
import { ActionForm } from "@/components/action-form";
import { api, CAN, currentStaff } from "@/lib/api";
import {
  amount,
  dateTime,
  invoiceBadge,
  invoiceStatus,
  merchantBadge,
  merchantStatus,
  monthLabel,
  offerBadge,
  offerStatus,
  percent,
} from "@/lib/format";

interface MerchantDetail {
  id: string;
  name: string;
  address: string;
  phone: string;
  status: string;
  commissionBps: number;
  createdAt: string;
  city: string;
  commune: string;
  members: { id: string; role: string; createdAt: string; removedAt: string | null; fullName: string; phone: string }[];
  offers: { id: string; title: string; unitLabel: string; status: string; currency: string; endsAt: string; confirmedUnits: number; thresholdUnits: number }[];
  invoices: { id: string; period: string; currency: string; ordersCount: number; baseMinor: number; commissionBps: number; commissionMinor: number; status: string }[];
}

export default async function MerchantPage({ params }: PageProps<"/merchants/[id]">) {
  const { id } = await params;
  const [m, staff] = await Promise.all([api<MerchantDetail>(`/admin/commerce/merchants/${id}`), currentStaff()]);
  const canManage = CAN.manageCommerce.includes(staff.role);
  const canBill = CAN.billMerchants.includes(staff.role);
  const active = m.members.filter((x) => !x.removedAt);
  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/merchants">← Boutiques</Link>
          <h1>
            {m.name} <span className={`badge badge-lg ${merchantBadge(m.status)}`}>{merchantStatus[m.status] ?? m.status}</span>
          </h1>
          <div className="muted">
            {m.address}, {m.commune}, {m.city} · <span className="mono">{m.phone}</span> · créée le {dateTime(m.createdAt)}
          </div>
        </div>
      </div>

      <div className="cols">
        <div>
          <div className="card">
            <h2>Offres</h2>
            <table>
              <thead>
                <tr>
                  <th>Produit</th>
                  <th>Réservé</th>
                  <th>Fin</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {m.offers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      Aucune offre pour l&apos;instant : le commerçant les crée depuis l&apos;app.
                    </td>
                  </tr>
                )}
                {m.offers.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/offers/${o.id}`}>{o.title}</Link>
                      <div className="muted">{o.unitLabel}</div>
                    </td>
                    <td>
                      {o.confirmedUnits} / {o.thresholdUnits}
                    </td>
                    <td>{dateTime(o.endsAt)}</td>
                    <td>
                      <span className={`badge ${offerBadge(o.status)}`}>{offerStatus[o.status] ?? o.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>Factures de commission</h2>
            <table>
              <thead>
                <tr>
                  <th>Mois</th>
                  <th>Retraits</th>
                  <th>Ventes</th>
                  <th>Commission</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {m.invoices.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Aucune facture émise.
                    </td>
                  </tr>
                )}
                {m.invoices.map((i) => (
                  <tr key={i.id}>
                    <td>{monthLabel(i.period)}</td>
                    <td>{i.ordersCount}</td>
                    <td>{amount(i.baseMinor, i.currency)}</td>
                    <td>
                      {amount(i.commissionMinor, i.currency)} <span className="muted">({percent(i.commissionBps)})</span>
                    </td>
                    <td>
                      <span className={`badge ${invoiceBadge(i.status)}`}>{invoiceStatus[i.status] ?? i.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Statut</h2>
            {canManage ? (
              <>
                {m.status !== "active" && (
                  <ActionForm
                    action={setMerchantStatus.bind(null, m.id, "active")}
                    submitLabel="Activer la boutique"
                    confirm="Activer cette boutique ? Elle pourra publier des offres."
                  />
                )}
                {m.status === "active" && (
                  <ActionForm
                    action={setMerchantStatus.bind(null, m.id, "suspended")}
                    submitLabel="Suspendre"
                    tone="danger"
                    confirm="Suspendre cette boutique ? Elle ne pourra plus publier d'offres."
                  >
                    <input name="reason" placeholder="Motif (obligatoire)" required minLength={3} aria-label="Motif" />
                  </ActionForm>
                )}
                {m.status === "suspended" && (
                  <p className="muted">Une boutique suspendue peut être réactivée ci-dessus. Les offres déjà ouvertes continuent.</p>
                )}
              </>
            ) : (
              <p className="muted">Votre rôle ne permet pas de changer le statut.</p>
            )}
          </div>

          <div className="card">
            <h2>Commission : {percent(m.commissionBps)}</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Part des ventes retirées, facturée à la boutique. Un changement ne touche que les retraits à venir.
            </p>
            {canBill ? (
              <ActionForm action={setCommission.bind(null, m.id)} submitLabel="Enregistrer" inline>
                <input
                  name="commission"
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  defaultValue={m.commissionBps / 100}
                  required
                  aria-label="Commission en pourcentage"
                />
              </ActionForm>
            ) : (
              <p className="muted">Réservé à la finance et au super administrateur.</p>
            )}
          </div>

          <div className="card">
            <h2>Personnes autorisées</h2>
            <table>
              <tbody>
                {m.members.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.fullName}
                      <div className="muted mono">{p.phone}</div>
                    </td>
                    <td>{p.role === "owner" ? "Propriétaire" : "Employé"}</td>
                    <td>
                      {p.removedAt ? (
                        <span className="badge">Retiré</span>
                      ) : (
                        canManage &&
                        active.length > 1 && (
                          <ActionForm
                            action={removeMerchantMember.bind(null, m.id, p.id)}
                            submitLabel="Retirer"
                            tone="secondary"
                            confirm={`Retirer ${p.fullName} de la boutique ?`}
                            inline
                          />
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canManage && (
              <ActionForm action={addMerchantMember.bind(null, m.id)} submitLabel="Ajouter" inline>
                <input name="phone" placeholder="Téléphone du membre (+243…)" required aria-label="Téléphone" />
                <select name="role" defaultValue="staff" aria-label="Rôle">
                  <option value="staff">Employé</option>
                  <option value="owner">Propriétaire</option>
                </select>
              </ActionForm>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
