import Link from "next/link";
import { api } from "@/lib/api";
import { merchantStatus, offerStatus, orderStatus } from "@/lib/format";

interface Results {
  merchants: { id: string; name: string; status: string }[];
  offers: { id: string; title: string; status: string; merchantName: string }[];
  orders: { id: string; pickupCode: string | null; pickupName: string; status: string; offerId: string; title: string }[];
  users: { id: string; fullName: string; phone: string }[];
  groups: { id: string; name: string; status: string }[];
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim();
  const r = q.length >= 2 ? await api<Results>(`/admin/commerce/search?q=${encodeURIComponent(q)}`) : null;
  const total = r ? r.merchants.length + r.offers.length + r.orders.length + r.users.length + r.groups.length : 0;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Recherche</h1>
          <div className="muted">Un nom, un numéro, un code de retrait, un produit, une boutique ou une tontine</div>
        </div>
        <form className="form-inline" method="get">
          <input name="q" defaultValue={q} placeholder="Rechercher…" aria-label="Rechercher" autoFocus />
          <button className="btn btn-primary">Chercher</button>
        </form>
      </div>
      {!r && <p className="empty">Tapez au moins 2 caractères.</p>}
      {r && total === 0 && <p className="empty">Rien ne correspond à « {q} ».</p>}
      {r && r.merchants.length > 0 && (
        <div className="card">
          <h2>Boutiques</h2>
          <table>
            <tbody>
              {r.merchants.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link href={`/merchants/${m.id}`}>{m.name}</Link>
                  </td>
                  <td>{merchantStatus[m.status] ?? m.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r && r.offers.length > 0 && (
        <div className="card">
          <h2>Offres</h2>
          <table>
            <tbody>
              {r.offers.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/offers/${o.id}`}>{o.title}</Link>
                  </td>
                  <td>{o.merchantName}</td>
                  <td>{offerStatus[o.status] ?? o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r && r.orders.length > 0 && (
        <div className="card">
          <h2>Commandes</h2>
          <table>
            <tbody>
              {r.orders.map((o) => (
                <tr key={o.id}>
                  <td className="mono">{o.pickupCode ?? "—"}</td>
                  <td>{o.pickupName}</td>
                  <td>
                    <Link href={`/offers/${o.offerId}`}>{o.title}</Link>
                  </td>
                  <td>{orderStatus[o.status] ?? o.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r && r.users.length > 0 && (
        <div className="card">
          <h2>Membres</h2>
          <table>
            <tbody>
              {r.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link href={`/users/${u.id}`}>{u.fullName}</Link>
                  </td>
                  <td className="mono">{u.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r && r.groups.length > 0 && (
        <div className="card">
          <h2>Tontines</h2>
          <table>
            <tbody>
              {r.groups.map((g) => (
                <tr key={g.id}>
                  <td>
                    <Link href={`/groups/${g.id}`}>{g.name}</Link>
                  </td>
                  <td>{g.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
