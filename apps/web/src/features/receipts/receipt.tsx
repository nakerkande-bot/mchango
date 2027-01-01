"use client";

import { tr } from "@/lib/i18n";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { amount, date, dateTime, METHODS } from "@/lib/format";
import { Action, Status, useLoad } from "@/components/ui-extra";

interface Receipt {
  receiptNumber: string;
  /** Présent sur le reçu d'une remise du président au bénéficiaire. */
  remittanceId?: string;
  groupName: string;
  cycleNumber: number;
  dueDate: string;
  currency: string;
  amountMinor: number;
  method: string;
  txReference: string | null;
  /** Absent du reçu d'une remise. */
  isLate?: boolean;
  payer: { fullName: string };
  beneficiary: { fullName: string };
  /** Le président s'il collecte, sinon le bénéficiaire. */
  receivedBy: { fullName: string };
  witness: { fullName: string } | null;
  confirmedAt: string;
  audit: { seq: number; hash: string };
  qrPayload: string;
}

/** Reçu d'une cotisation, ou de la somme remise par le président (`remittance`). */
export function ReceiptScreen({ id, remittance }: { id: string; remittance?: boolean }) {
  const { data: r, error, reload } = useLoad<Receipt>(`/${remittance ? "remittances" : "contributions"}/${id}/receipt`);
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (r) void QRCode.toDataURL(r.qrPayload, { width: 440, margin: 1 }).then(setQr);
  }, [r]);
  if (!r) return <Status error={error} reload={reload} />;

  const rows: [string, string][] = [
    [tr("Tontine"), r.groupName],
    [tr("Tour"), tr("{1} (échéance {2})", r.cycleNumber, date(r.dueDate))],
    [r.remittanceId ? tr("Remis par") : tr("Payé par"), r.payer.fullName],
    [tr("Reçu par"), r.receivedBy.fullName],
    ...(r.receivedBy.fullName === r.beneficiary.fullName ? [] : [[tr("Pour le tour de"), r.beneficiary.fullName] as [string, string]]),
    ...(r.witness ? [[tr("Témoin"), r.witness.fullName] as [string, string]] : []),
    [tr("Moyen"), METHODS[r.method] ?? r.method],
    ...(r.txReference ? [[tr("ID de transaction"), r.txReference] as [string, string]] : []),
    [tr("Confirmé le"), dateTime(r.confirmedAt)],
    [tr("Journal"), `n° ${r.audit.seq} · ${r.audit.hash.slice(0, 12)}…`],
  ];
  const text = [tr("Reçu Mchango {1} : {2}", r.receiptNumber, amount(r.amountMinor, r.currency)), ...rows.map(([k, v]) => `${k} : ${v}`)].join("\n");

  return (
    <>
      <h1>{tr("Reçu {1}", r.receiptNumber)}</h1>
      {r.remittanceId && <p>{tr("Somme du tour, remise par le président à la personne dont c'est le tour.")}</p>}
      <p className="code">{amount(r.amountMinor, r.currency)}</p>
      {r.isLate && <p className="warning">{tr("Payé en retard.")}</p>}
      {rows.map(([k, v]) => (
        <div className="row" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img className="qr" src={qr} alt={tr("QR code du reçu")} />}
      <p>{tr("Accord enregistré entre membres. Mchango ne détient ni ne garantit aucun fonds.")}</p>
      <Action
        label={tr("Partager le reçu")}
        run={async () => {
          if (navigator.share) await navigator.share({ text }).catch(() => {});
          else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
        }}
      />
    </>
  );
}
