import Link from "next/link";
import { createMerchant } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { Pager, pageFrom } from "@/components/pager";
import { api, CAN, currentStaff } from "@/lib/api";
import { dateTime, merchantBadge, merchantStatus, percent } from "@/lib/format";

interface MerchantRow {
  id: string;
  name: string;
  address: string;
  status: string;
  commissionBps: number;
  city: string;
  commune: string;
  openOffers: number;
  members: number;
  lastPickupAt: string | null;
}

interface Zone {
  id: string;
  city: string;
  commune: string;
  isActive: boolean;
}

export default async function MerchantsPage({ searchParams }: PageProps<"/merchants">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "");
  const status = String(sp.status ?? "");
  const page = pageFrom(sp.page);
  const [merchants, zones, staff] = await Promise.all([
    api<MerchantRow[]>(`/admin/commerce/merchants?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}&page=${page}`),
    api<Zone[]>("/admin/commerce/zones"),
    currentStaff(),
  ]);
  const canManage = CAN.manageCommerce.includes(staff.role);
  const activeZones = zones.filter((z) => z.isActive);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Boutiques</h1>
          <div className="muted">Les commerçants partenaires : ils encaissent eux-mêmes, Mchango ne touche jamais l&apos;argent</div>
        </div>
        <form className="form-inline" method="get">
          <input name="q" defaultValue={q} placeholder="Nom ou adresse" aria-label="Rechercher" />
          <select name="status" defaultValue={status} aria-label="Statut">
            <option value="">Tous les statuts</option>
            {Object.entries(merchantStatus).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="btn btn-primary">Filtrer</button>
        </form>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Boutique</th>
              <th>Zone</th>
              <th>Offres ouvertes</th>
              <th>Personnes autorisées</th>
              <th>Commission</th>
              <th>Dernier retrait</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {merchants.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune boutique ne correspond à ces filtres.
                </td>
              </tr>
            )}
            {merchants.map((m) => (
              <tr key={m.id}>
                <td>
                  <Link href={`/merchants/${m.id}`}>{m.name}</Link>
                  <div className="muted">{m.address}</div>
                </td>
                <td>
                  {m.commune}, {m.city}
                </td>
                <td>{m.openOffers}</td>
                <td>{m.members}</td>
                <td>{percent(m.commissionBps)}</td>
                <td>{dateTime(m.lastPickupAt)}</td>
                <td>
                  <span className={`badge ${merchantBadge(m.status)}`}>{merchantStatus[m.status] ?? m.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/merchants" params={{ q, status }} page={page} count={merchants.length} />

      {canManage && (
        <div className="card">
          <h2>Nouvelle boutique</h2>
          {activeZones.length === 0 ? (
            <p className="muted">
              Ajoutez d&apos;abord une <Link href="/zones">zone de retrait</Link>.
            </p>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>
                La boutique est créée « à activer » : activez-la quand l&apos;accord écrit est signé. Ajoutez ensuite la personne
                qui gérera les offres (elle doit déjà avoir un compte dans l&apos;app).
              </p>
              <ActionForm action={createMerchant} submitLabel="Créer la boutique">
                <input name="name" placeholder="Nom de la boutique" required minLength={2} aria-label="Nom" />
                <select name="zoneId" required aria-label="Zone de retrait" defaultValue="">
                  <option value="" disabled>
                    Zone de retrait
                  </option>
                  {activeZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.commune}, {z.city}
                    </option>
                  ))}
                </select>
                <input name="address" placeholder="Adresse de retrait" required minLength={3} aria-label="Adresse" />
                <input name="phone" placeholder="Téléphone (+243…)" required aria-label="Téléphone" />
                <input
                  name="commission"
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  defaultValue="3"
                  required
                  aria-label="Commission en pourcentage"
                />
                <span className="muted">Commission en % (0 à 10)</span>
              </ActionForm>
            </>
          )}
        </div>
      )}
    </>
  );
}
