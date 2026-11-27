import Link from "next/link";
import { cancelOffer } from "../../../actions";
import { ActionForm } from "@/components/action-form";
import { api, CAN, currentStaff } from "@/lib/api";
import { amount, dateTime, offerBadge, offerStatus, orderBadge, orderStatus, percent } from "@/lib/format";

interface OfferDetail {
  id: string;
  title: string;
  description: string | null;
  unitLabel: string;
  status: string;
  currency: string;
  endsAt: string;
  regularPriceMinor: number;
  finalUnitPriceMinor: number | null;
  closedAt: string | null;
  pickupWindowHours: number;
  createdAt: string;
  merchantId: string;
  merchantName: string;
  commissionBps: number;
  commune: string;
  confirmedUnits: number;
  thresholdUnits: number;
  reachedUnitPriceMinor: number | null;
  tiers: { minQuantity: number; unitPriceMinor: number }[];
  orders: { id: string; quantity: number; status: string; pickupCode: string | null; pickupName: string; createdAt: string; fullName: string; phone: string }[];
}

export default async function OfferPage({ params }: PageProps<"/offers/[id]">) {
  const { id } = await params;
  const [o, staff] = await Promise.all([api<OfferDetail>(`/admin/commerce/offers/${id}`), currentStaff()]);
  const canCancel = CAN.manageCommerce.includes(staff.role) && (o.status === "draft" || o.status === "open");
  const progress = o.thresholdUnits === 0 ? 0 : Math.min(100, Math.round((o.confirmedUnits * 100) / o.thresholdUnits));
  const unitPrice = o.finalUnitPriceMinor ?? o.reachedUnitPriceMinor;
  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/offers">← Offres</Link>
          <h1>
            {o.title} <span className={`badge badge-lg ${offerBadge(o.status)}`}>{offerStatus[o.status] ?? o.status}</span>
          </h1>
          <div className="muted">
            {o.unitLabel} · <Link href={`/merchants/${o.merchantId}`}>{o.merchantName}</Link>, {o.commune} · fin le{" "}
            {dateTime(o.endsAt)} · retrait sous {o.pickupWindowHours} h
          </div>
        </div>
      </div>

      <div className="cols">
        <div>
          <div className="card">
            <h2>Réservations</h2>
            <p>
              <strong>
                {o.confirmedUnits} / {o.thresholdUnits}
              </strong>{" "}
              unités pour le seuil minimum
            </p>
            <div className="meter" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress}%` }} />
            </div>
            <table style={{ marginTop: 14 }}>
              <thead>
                <tr>
                  <th>Acheteur</th>
                  <th>Quantité</th>
                  <th>Code</th>
                  <th>Date</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {o.orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Aucune réservation.
                    </td>
                  </tr>
                )}
                {o.orders.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.fullName}
                      <div className="muted mono">{x.phone}</div>
                    </td>
                    <td>{x.quantity}</td>
                    <td className="mono">{x.pickupCode ?? "—"}</td>
                    <td>{dateTime(x.createdAt)}</td>
                    <td>
                      <span className={`badge ${orderBadge(x.status)}`}>{orderStatus[x.status] ?? x.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div className="card">
            <h2>Prix</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Prix habituel : {amount(o.regularPriceMinor, o.currency)}
            </p>
            <table>
              <tbody>
                {o.tiers.map((t) => (
                  <tr key={t.minQuantity}>
                    <td>À partir de {t.minQuantity}</td>
                    <td>
                      <strong>{amount(t.unitPriceMinor, o.currency)}</strong>
                    </td>
                    <td>{o.confirmedUnits >= t.minQuantity ? <span className="badge badge-ok">Atteint</span> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {unitPrice !== null && (
              <p style={{ marginBottom: 0 }}>
                {o.finalUnitPriceMinor !== null ? "Prix final" : "Prix actuel"} : <strong>{amount(unitPrice, o.currency)}</strong>{" "}
                <span className="muted">· commission de la boutique : {percent(o.commissionBps)}</span>
              </p>
            )}
          </div>

          {canCancel && (
            <div className="card">
              <h2>Annuler l&apos;offre</h2>
              <p className="muted" style={{ marginTop: 0 }}>
                À utiliser en cas d&apos;erreur de prix ou de litige : les réservations sont annulées, personne ne paie.
              </p>
              <ActionForm
                action={cancelOffer.bind(null, o.id)}
                submitLabel="Annuler l'offre"
                tone="danger"
                confirm="Annuler cette offre et toutes ses réservations ? Cette action est définitive."
              >
                <input name="reason" placeholder="Motif (obligatoire)" required minLength={3} aria-label="Motif" />
              </ActionForm>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
