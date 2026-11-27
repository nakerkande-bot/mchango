import Link from "next/link";
import { Pager, pageFrom } from "@/components/pager";
import { api, CAN, currentStaff } from "@/lib/api";
import { amount, dateTime, offerBadge, offerStatus } from "@/lib/format";

interface OfferRow {
  id: string;
  title: string;
  unitLabel: string;
  status: string;
  currency: string;
  endsAt: string;
  regularPriceMinor: number;
  merchantName: string;
  commune: string;
  confirmedUnits: number;
  thresholdUnits: number;
  reachedUnitPriceMinor: number | null;
}

export default async function OffersPage({ searchParams }: PageProps<"/offers">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "");
  const status = String(sp.status ?? "");
  const page = pageFrom(sp.page);
  const [offers, staff] = await Promise.all([
    api<OfferRow[]>(`/admin/commerce/offers?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&page=${page}`),
    currentStaff(),
  ]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Offres</h1>
          <div className="muted">Les plus récentes d&apos;abord, 50 par page</div>
        </div>
        <form className="form-inline" method="get">
          <input name="q" defaultValue={q} placeholder="Produit ou boutique" aria-label="Rechercher" />
          <select name="status" defaultValue={status} aria-label="Statut">
            <option value="">Tous les statuts</option>
            {Object.entries(offerStatus).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="btn btn-primary">Filtrer</button>
          {CAN.exportCommerce.includes(staff.role) && (
            <a className="btn btn-secondary" href="/export?scope=commerce&kind=offers">
              Exporter (CSV)
            </a>
          )}
        </form>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Produit</th>
              <th>Boutique</th>
              <th>Prix habituel</th>
              <th>Prix atteint</th>
              <th>Réservé / seuil</th>
              <th>Fin</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {offers.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune offre ne correspond à ces filtres.
                </td>
              </tr>
            )}
            {offers.map((o) => (
              <tr key={o.id}>
                <td>
                  <Link href={`/offers/${o.id}`}>{o.title}</Link>
                  <div className="muted">{o.unitLabel}</div>
                </td>
                <td>
                  {o.merchantName}
                  <div className="muted">{o.commune}</div>
                </td>
                <td>{amount(o.regularPriceMinor, o.currency)}</td>
                <td>{o.reachedUnitPriceMinor === null ? "—" : amount(o.reachedUnitPriceMinor, o.currency)}</td>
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
      <Pager path="/offers" params={{ q, status }} page={page} count={offers.length} />
    </>
  );
}
