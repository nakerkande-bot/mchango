import { createZone, setZoneActive } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { api, CAN, currentStaff } from "@/lib/api";

interface Zone {
  id: string;
  city: string;
  commune: string;
  isActive: boolean;
  merchants: number;
  openOffers: number;
}

export default async function ZonesPage() {
  const [zones, staff] = await Promise.all([api<Zone[]>("/admin/commerce/zones"), currentStaff()]);
  const canManage = CAN.manageCommerce.includes(staff.role);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Zones de retrait</h1>
          <div className="muted">
            Liste fermée par commune : les membres choisissent leur zone pour voir les offres près de chez eux.
          </div>
        </div>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Ville</th>
              <th>Commune</th>
              <th>Boutiques</th>
              <th>Offres ouvertes</th>
              <th>État</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {zones.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Aucune zone. Ajoutez-en une avant de créer des boutiques.
                </td>
              </tr>
            )}
            {zones.map((z) => (
              <tr key={z.id}>
                <td>{z.city}</td>
                <td>{z.commune}</td>
                <td>{z.merchants}</td>
                <td>{z.openOffers}</td>
                <td>
                  <span className={`badge ${z.isActive ? "badge-ok" : ""}`}>{z.isActive ? "Active" : "Retirée"}</span>
                </td>
                {canManage && (
                  <td>
                    <ActionForm
                      action={setZoneActive.bind(null, z.id, !z.isActive)}
                      submitLabel={z.isActive ? "Retirer" : "Réactiver"}
                      tone="secondary"
                      inline
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canManage && (
        <div className="card">
          <h2>Ajouter une zone</h2>
          <ActionForm action={createZone} submitLabel="Ajouter" inline>
            <input name="city" placeholder="Ville (ex. Lubumbashi)" required minLength={2} aria-label="Ville" />
            <input name="commune" placeholder="Commune (ex. Kampemba)" required minLength={2} aria-label="Commune" />
          </ActionForm>
        </div>
      )}
    </>
  );
}
