import Link from "next/link";
import { CommerceAlerts } from "@/components/commerce-alerts";
import { Stat, toneFor } from "@/components/stat";
import { api } from "@/lib/api";
import { amount } from "@/lib/format";

interface CommerceDashboard {
  openOffers: number;
  draftOffers: number;
  activeMerchants: number;
  pendingMerchants: number;
  reservedUnits: number;
  newReservations_7d: number;
  pickupsToday: number;
  awaitingPickup: number;
  noShows_30d: number;
  invoicesUnpaid: number;
  thresholdRate: number | null;
  offersEnded: number;
  monthVolume: { currency: string; orders: number; soldMinor: number; commissionMinor: number }[];
}

export default async function CommercePage() {
  const d = await api<CommerceDashboard>("/admin/commerce/dashboard");
  return (
    <>
      <section className="welcome">
        <div>
          <h1>Achats groupés</h1>
          <p>
            {d.openOffers === 0
              ? "Aucune offre ouverte pour le moment."
              : `${d.openOffers} offre(s) ouverte(s), ${d.reservedUnits} unité(s) réservée(s).`}
          </p>
        </div>
        <span className="pill">
          {d.activeMerchants} boutique(s) active(s)
          {d.pendingMerchants > 0 ? ` · ${d.pendingMerchants} à activer` : ""}
        </span>
      </section>

      <div className="section-title">
        <h2>Aujourd&apos;hui</h2>
      </div>
      <div className="grid">
        <Stat label="Offres ouvertes" value={d.openOffers} icon="offer" href="/offers?status=open" />
        <Stat label="Brouillons à publier" value={d.draftOffers} icon="note" href="/offers?status=draft" tone={toneFor(d.draftOffers)} />
        <Stat label="Réservations (7 jours)" value={d.newReservations_7d} icon="receipt" href="/orders?status=reserved" />
        <Stat label="À retirer en boutique" value={d.awaitingPickup} icon="clock" href="/orders?status=ready" />
        <Stat label="Retraits aujourd'hui" value={d.pickupsToday} icon="check" href="/orders?status=picked_up" />
        <Stat
          label="Non-retraits (30 jours)"
          value={d.noShows_30d}
          icon="alert"
          href="/orders?status=expired"
          tone={toneFor(d.noShows_30d, 5)}
        />
      </div>

      <div className="section-title">
        <h2>Santé du commerce</h2>
        <Link className="btn btn-secondary" href="/report">
          Rapport de pilote
        </Link>
      </div>
      <div className="grid">
        <Stat
          label="Offres qui atteignent leur seuil"
          value={d.thresholdRate === null ? "—" : `${d.thresholdRate} %`}
          icon="chart"
          hint={d.offersEnded === 0 ? "Aucune offre terminée" : `sur ${d.offersEnded} offre(s) terminée(s)`}
          tone={d.thresholdRate !== null && d.thresholdRate < 50 ? "warn" : undefined}
        />
        {d.monthVolume.length === 0 ? (
          <Stat label="Ventes retirées ce mois" value="0" icon="shop" hint="Aucun retrait confirmé ce mois-ci" />
        ) : (
          d.monthVolume.map((v) => (
            <Stat
              key={v.currency}
              label={`Ventes retirées ce mois (${v.currency})`}
              value={amount(v.soldMinor, v.currency)}
              icon="shop"
              hint={`${v.orders} retrait(s) · commission ${amount(v.commissionMinor, v.currency)}`}
            />
          ))
        )}
        <Stat
          label="Factures à régler"
          value={d.invoicesUnpaid}
          icon="receipt"
          href="/invoices"
          tone={toneFor(d.invoicesUnpaid)}
        />
      </div>

      <CommerceAlerts />
    </>
  );
}
