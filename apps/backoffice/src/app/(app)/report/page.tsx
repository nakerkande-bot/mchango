import Link from "next/link";
import { Stat } from "@/components/stat";
import { api } from "@/lib/api";
import { amount } from "@/lib/format";

interface Report {
  days: number;
  offers: { reached: number; missed: number; running: number; thresholdRate: number | null };
  averageUnitsPerOffer: number;
  pickups: { pickedUp: number; expired: number; pickupRate: number | null };
  buyers: number;
  smsSent: number;
  smsPerBuyer: number | null;
  merchants: { id: string; name: string; pickups: number; soldMinor: number; currency: string | null }[];
}

const PERIODS = [7, 30, 90];

const pct = (n: number | null) => (n === null ? "—" : `${n} %`);

export default async function ReportPage({ searchParams }: PageProps<"/report">) {
  const sp = await searchParams;
  const requested = Number(sp.days);
  const days = PERIODS.includes(requested) ? requested : 30;
  const r = await api<Report>(`/admin/commerce/report?days=${days}`);
  const ended = r.offers.reached + r.offers.missed;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rapport de pilote</h1>
          <div className="muted">
            Les indicateurs à mesurer pour savoir si le modèle tient (docs/modele-economique.md, §6) : les {r.days} derniers jours.
          </div>
        </div>
        <div className="form-inline">
          {PERIODS.map((p) => (
            <Link key={p} className={`btn ${p === days ? "btn-primary" : "btn-secondary"}`} href={`/report?days=${p}`}>
              {p} jours
            </Link>
          ))}
        </div>
      </div>

      <div className="section-title">
        <h2>1 · Les offres atteignent-elles leur seuil ?</h2>
      </div>
      <div className="grid">
        <Stat
          label="Offres qui atteignent leur seuil"
          value={pct(r.offers.thresholdRate)}
          icon="chart"
          hint={ended === 0 ? "Aucune offre terminée sur la période" : `${r.offers.reached} sur ${ended} offre(s) terminée(s)`}
          tone={r.offers.thresholdRate !== null && r.offers.thresholdRate < 50 ? "warn" : undefined}
        />
        <Stat label="Offres manquées" value={r.offers.missed} icon="alert" hint="Seuil non atteint : annulées, personne n'a payé" />
        <Stat label="Offres en cours" value={r.offers.running} icon="offer" />
        <Stat label="Unités moyennes par offre" value={r.averageUnitsPerOffer} icon="receipt" hint="Hors réservations annulées" />
      </div>

      <div className="section-title">
        <h2>2 · Les commandes sont-elles retirées ?</h2>
      </div>
      <div className="grid">
        <Stat
          label="Taux de retrait"
          value={pct(r.pickups.pickupRate)}
          icon="check"
          hint={`${r.pickups.pickedUp} retirée(s), ${r.pickups.expired} non retirée(s)`}
          tone={r.pickups.pickupRate !== null && r.pickups.pickupRate < 80 ? "warn" : undefined}
        />
        <Stat label="Acheteurs" value={r.buyers} icon="users" hint="Personnes ayant réservé" />
      </div>

      <div className="section-title">
        <h2>3 · Combien coûte un membre actif ?</h2>
      </div>
      <div className="grid">
        <Stat label="SMS envoyés" value={r.smsSent} icon="sms" />
        <Stat
          label="SMS par acheteur"
          value={r.smsPerBuyer ?? "—"}
          icon="sms"
          hint="Multipliez par le prix d'un SMS de votre fournisseur pour avoir le coût par membre"
        />
      </div>

      <div className="section-title">
        <h2>4 · Les boutiques</h2>
        <Link className="btn btn-secondary" href="/merchants">
          Toutes les boutiques
        </Link>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Boutique</th>
              <th>Retraits sur la période</th>
              <th>Ventes (tous temps)</th>
            </tr>
          </thead>
          <tbody>
            {r.merchants.length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  Aucune boutique active.
                </td>
              </tr>
            )}
            {r.merchants.map((m) => (
              <tr key={`${m.id}${m.currency}`}>
                <td>
                  <Link href={`/merchants/${m.id}`}>{m.name}</Link>
                </td>
                <td>{m.pickups}</td>
                <td>{m.currency ? amount(m.soldMinor, m.currency) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        Le taux de commission acceptable et la disposition à payer des organisations se mesurent en parlant aux
        commerçants : ces deux chiffres ne sortent pas de la base.
      </p>
    </>
  );
}
