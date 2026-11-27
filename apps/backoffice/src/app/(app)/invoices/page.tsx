import Link from "next/link";
import { generateInvoices, settleInvoice } from "../../actions";
import { ActionForm } from "@/components/action-form";
import { api, CAN, currentStaff } from "@/lib/api";
import { amount, dateTime, invoiceBadge, invoiceStatus, monthLabel, percent } from "@/lib/format";

interface InvoiceRow {
  id: string;
  period: string;
  currency: string;
  ordersCount: number;
  baseMinor: number;
  commissionBps: number;
  commissionMinor: number;
  status: string;
  issuedAt: string;
  settledAt: string | null;
  note: string | null;
  merchantId: string;
  merchantName: string;
}

/** Le dernier mois terminé, au fuseau de Lubumbashi : « AAAA-MM ». */
function lastFinishedMonth(): string {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lubumbashi" }));
  now.setDate(1);
  now.setMonth(now.getMonth() - 1);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default async function InvoicesPage({ searchParams }: PageProps<"/invoices">) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(String(sp.month ?? "")) ? String(sp.month) : "";
  const [invoices, staff] = await Promise.all([api<InvoiceRow[]>(`/admin/commerce/invoices?month=${month}`), currentStaff()]);
  const canBill = CAN.billMerchants.includes(staff.role);
  const due = invoices.filter((i) => i.status === "issued");
  const totals = new Map<string, number>();
  for (const i of due) totals.set(i.currency, (totals.get(i.currency) ?? 0) + i.commissionMinor);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Factures de commission</h1>
          <div className="muted">
            Mchango n&apos;encaisse pas pour les boutiques : chaque mois, la commission est calculée sur les retraits confirmés et
            facturée à la boutique. {due.length > 0 && `À régler : ${[...totals].map(([c, n]) => amount(n, c)).join(" + ")}.`}
          </div>
        </div>
        <form className="form-inline" method="get">
          <input type="month" name="month" defaultValue={month} aria-label="Mois" />
          <button className="btn btn-primary">Filtrer</button>
          {CAN.exportCommerce.includes(staff.role) && (
            <a className="btn btn-secondary" href={`/export?scope=commerce&kind=invoices&month=${month}`}>
              Exporter (CSV)
            </a>
          )}
        </form>
      </div>

      {canBill && (
        <div className="card">
          <h2>Émettre les factures d&apos;un mois</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Seulement un mois terminé. Refaire l&apos;opération ne crée pas de doublon : une facture déjà émise ne change pas.
          </p>
          <ActionForm action={generateInvoices} submitLabel="Émettre" inline>
            <input type="month" name="month" defaultValue={lastFinishedMonth()} required aria-label="Mois à facturer" />
          </ActionForm>
        </div>
      )}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Mois</th>
              <th>Boutique</th>
              <th>Retraits</th>
              <th>Ventes</th>
              <th>Commission due</th>
              <th>Statut</th>
              {canBill && <th />}
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune facture. Elles apparaissent après l&apos;émission d&apos;un mois terminé.
                </td>
              </tr>
            )}
            {invoices.map((i) => (
              <tr key={i.id}>
                <td>{monthLabel(i.period)}</td>
                <td>
                  <Link href={`/merchants/${i.merchantId}`}>{i.merchantName}</Link>
                </td>
                <td>{i.ordersCount}</td>
                <td>{amount(i.baseMinor, i.currency)}</td>
                <td>
                  <strong>{amount(i.commissionMinor, i.currency)}</strong> <span className="muted">({percent(i.commissionBps)})</span>
                </td>
                <td>
                  <span className={`badge ${invoiceBadge(i.status)}`}>{invoiceStatus[i.status] ?? i.status}</span>
                  {i.settledAt && <div className="muted">{dateTime(i.settledAt)}</div>}
                  {i.note && <div className="muted">{i.note}</div>}
                </td>
                {canBill && (
                  <td>
                    {i.status === "issued" && (
                      <div style={{ display: "grid", gap: 6 }}>
                        <ActionForm action={settleInvoice.bind(null, i.id, "paid")} submitLabel="Marquer réglée" inline confirm="Confirmer que cette commission a été reçue ?">
                          <input name="note" placeholder="Référence du paiement" aria-label="Référence" />
                        </ActionForm>
                        <ActionForm action={settleInvoice.bind(null, i.id, "void")} submitLabel="Annuler" tone="secondary" inline confirm="Annuler cette facture ?">
                          <input name="note" placeholder="Motif (obligatoire)" required minLength={3} aria-label="Motif" />
                        </ActionForm>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
