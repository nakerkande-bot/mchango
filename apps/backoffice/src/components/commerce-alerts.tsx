import Link from "next/link";
import { api } from "@/lib/api";
import { amount, dateTime, monthLabel } from "@/lib/format";

interface CommerceAlertsData {
  endingBelow: { id: string; title: string; merchantName: string; endsAt: string; confirmedUnits: number; thresholdUnits: number }[];
  inactive: { id: string; name: string }[];
  noShowBuyers: { id: string; fullName: string; noShows: number }[];
  noShowMerchants: { id: string; name: string; noShows: number }[];
  unpaid: { id: string; merchantName: string; period: string; currency: string; commissionMinor: number; late: boolean }[];
}

/** Signaux du commerce : offres qui risquent de manquer leur seuil, boutiques inactives, non-retraits, factures en retard. */
export async function CommerceAlerts() {
  const a = await api<CommerceAlertsData>("/admin/commerce/alerts");
  const total =
    a.endingBelow.length + a.inactive.length + a.noShowBuyers.length + a.noShowMerchants.length + a.unpaid.length;
  return (
    <section className="card">
      <div className="section-head">
        <h2>
          Alertes commerce <span className={`badge ${total > 0 ? "badge-warn" : "badge-ok"}`}>{total}</span>
        </h2>
        <p className="muted">Des repères à vérifier, pas des preuves : rien n&apos;est bloqué automatiquement.</p>
      </div>
      {total === 0 ? (
        <p className="empty">Aucune offre en danger, aucun non-retrait répété, aucune facture en retard.</p>
      ) : (
        <table>
          <tbody>
            {a.endingBelow.map((o) => (
              <tr key={`e${o.id}`}>
                <td>
                  <span className="badge badge-warn">Seuil menacé</span>
                </td>
                <td>
                  <Link href={`/offers/${o.id}`}>{o.title}</Link> · {o.merchantName}
                </td>
                <td>
                  {o.confirmedUnits} / {o.thresholdUnits} unités, fin le {dateTime(o.endsAt)}
                </td>
              </tr>
            ))}
            {a.unpaid.map((i) => (
              <tr key={`u${i.id}`}>
                <td>
                  <span className={`badge ${i.late ? "badge-danger" : "badge-warn"}`}>{i.late ? "Facture en retard" : "Facture à régler"}</span>
                </td>
                <td>
                  <Link href="/invoices">{i.merchantName}</Link>
                </td>
                <td>
                  {monthLabel(i.period)} · {amount(i.commissionMinor, i.currency)}
                </td>
              </tr>
            ))}
            {a.noShowMerchants.map((m) => (
              <tr key={`m${m.id}`}>
                <td>
                  <span className="badge badge-danger">Non-retraits</span>
                </td>
                <td>
                  <Link href={`/merchants/${m.id}`}>{m.name}</Link>
                </td>
                <td>{m.noShows} commandes non retirées en 90 jours</td>
              </tr>
            ))}
            {a.noShowBuyers.map((b) => (
              <tr key={`b${b.id}`}>
                <td>
                  <span className="badge badge-warn">Non-retraits</span>
                </td>
                <td>{b.fullName}</td>
                <td>{b.noShows} commandes non retirées en 90 jours</td>
              </tr>
            ))}
            {a.inactive.map((m) => (
              <tr key={`i${m.id}`}>
                <td>
                  <span className="badge">Inactive</span>
                </td>
                <td>
                  <Link href={`/merchants/${m.id}`}>{m.name}</Link>
                </td>
                <td>Aucune offre depuis 30 jours</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
