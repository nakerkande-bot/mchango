import Link from "next/link";
import { Pager, pageFrom } from "@/components/pager";
import { api, CAN, currentStaff } from "@/lib/api";
import { amount, dateTime, methodLabels, orderBadge, orderStatus } from "@/lib/format";

interface OrderRow {
  id: string;
  quantity: number;
  status: string;
  pickupCode: string | null;
  pickupName: string;
  createdAt: string;
  offerId: string;
  title: string;
  unitLabel: string;
  currency: string;
  finalUnitPriceMinor: number | null;
  merchantName: string;
  fullName: string;
  phone: string;
  payMethod: string | null;
  payStatus: string | null;
  pickedUpAt: string | null;
}

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "");
  const status = String(sp.status ?? "");
  const offerId = String(sp.offerId ?? "");
  const page = pageFrom(sp.page);
  const [orders, staff] = await Promise.all([
    api<OrderRow[]>(
      `/admin/commerce/orders?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&offerId=${encodeURIComponent(offerId)}&page=${page}`,
    ),
    currentStaff(),
  ]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Commandes et retraits</h1>
          <div className="muted">
            Le paiement et le retrait sont confirmés par la boutique, jamais par Mchango. Non retirée = le délai est passé.
          </div>
        </div>
        <form className="form-inline" method="get">
          <input name="q" defaultValue={q} placeholder="Code, nom ou produit" aria-label="Rechercher" />
          <select name="status" defaultValue={status} aria-label="Statut">
            <option value="">Tous les statuts</option>
            {Object.entries(orderStatus).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {offerId && <input type="hidden" name="offerId" value={offerId} />}
          <button className="btn btn-primary">Filtrer</button>
          {CAN.exportCommerce.includes(staff.role) && (
            <>
              <a className="btn btn-secondary" href="/export?scope=commerce&kind=orders">
                Commandes (CSV)
              </a>
              <a className="btn btn-secondary" href="/export?scope=commerce&kind=pickups">
                Retraits (CSV)
              </a>
            </>
          )}
        </form>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Produit</th>
              <th>Acheteur</th>
              <th>Code</th>
              <th>Montant</th>
              <th>Paiement</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune commande ne correspond à ces filtres.
                </td>
              </tr>
            )}
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{dateTime(o.createdAt)}</td>
                <td>
                  <Link href={`/offers/${o.offerId}`}>{o.title}</Link>
                  <div className="muted">
                    {o.quantity} × {o.unitLabel} · {o.merchantName}
                  </div>
                </td>
                <td>
                  {o.fullName}
                  <div className="muted mono">{o.phone}</div>
                </td>
                <td className="mono">{o.pickupCode ?? "—"}</td>
                <td>{o.finalUnitPriceMinor === null ? "—" : amount(o.quantity * o.finalUnitPriceMinor, o.currency)}</td>
                <td>
                  {o.payMethod ? `${methodLabels[o.payMethod] ?? o.payMethod}${o.payStatus === "confirmed" ? " · confirmé" : " · déclaré"}` : "—"}
                </td>
                <td>
                  <span className={`badge ${orderBadge(o.status)}`}>{orderStatus[o.status] ?? o.status}</span>
                  {o.pickedUpAt && <div className="muted">{dateTime(o.pickedUpAt)}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/orders" params={{ q, status, offerId }} page={page} count={orders.length} />
    </>
  );
}
