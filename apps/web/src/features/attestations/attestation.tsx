"use client";

import { labels, tr } from "@/lib/i18n";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { amount, date, dateTime } from "@/lib/format";
import { Action, Status, useLoad } from "@/components/ui-extra";

interface Stats {
  memberSince: string;
  tontines: { joined: number; completed: number };
  contributions: { confirmed: number; onTime: number; late: number; rejected: number };
  onTimeRatePercent: number | null;
  turnsReceived: number;
  amounts?: { currency: string; paidMinor: number }[];
}

interface Attestation {
  id: string;
  code: string;
  status: string;
  content: Stats & { holder: { fullName: string } };
  contentHash: string;
  qrPayload: string;
  issuedAt: string;
  expiresAt: string;
}

const VALIDITY = labels({ valid: "Valable", expired: "Expirée", revoked: "Retirée par le membre" });
/** « K7MPQ2XWAB » → « K7MPQ-2XWAB » : plus facile à dicter. */
const spell = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;

function StatsCard({ stats: s }: { stats: Stats }) {
  const rows: [string, string | number][] = [
    [tr("Paiements confirmés"), s.contributions.confirmed],
    [tr("À temps"), s.contributions.onTime],
    [tr("En retard"), s.contributions.late],
    ...(s.contributions.rejected ? [[tr("Rejetés"), s.contributions.rejected] as [string, number]] : []),
    [tr("Tours reçus"), s.turnsReceived],
    [tr("Tontines"), tr("{1} · terminées : {2}", s.tontines.joined, s.tontines.completed)],
    [tr("Membre depuis"), date(s.memberSince)],
    ...(s.amounts ?? []).map((a) => [tr("Montant versé"), amount(Number(a.paidMinor), a.currency)] as [string, string]),
  ];
  return (
    <div className="card">
      <p className="code">{s.onTimeRatePercent === null ? "—" : `${s.onTimeRatePercent} %`}</p>
      <p>{tr("des paiements confirmés faits à temps")}</p>
      {rows.map(([k, v]) => (
        <div className="row" key={k + v}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}

/** Relevé figé de mes cotisations, à montrer à une IMF ou un bailleur (spec/attestations.md). */
export function AttestationScreen() {
  const stats = useLoad<Stats>("/me/attestation-stats");
  const issued = useLoad<Attestation[]>("/me/attestations");
  const [withAmounts, setWithAmounts] = useState(false);
  const [open, setOpen] = useState<Attestation | null>(null);
  if (!stats.data || !issued.data) return <Status error={stats.error ?? issued.error} reload={() => Promise.all([stats.reload(), issued.reload()])} />;
  if (open)
    return (
      <Card
        a={open}
        close={async () => {
          setOpen(null);
          await issued.reload();
        }}
      />
    );
  return (
    <>
      <h1>{tr("Attestation de régularité")}</h1>
      <p>{tr("Prouvez votre sérieux à une IMF, une coopec ou un bailleur : vos cotisations confirmées, vérifiables par un code.")}</p>
      <StatsCard stats={withAmounts ? stats.data : { ...stats.data, amounts: undefined }} />
      {stats.data.contributions.confirmed === 0 ? (
        <p>{tr("Disponible après votre premier paiement confirmé.")}</p>
      ) : (
        <>
          <label className="check">
            <input type="checkbox" checked={withAmounts} onChange={(e) => setWithAmounts(e.target.checked)} />
            <span>{tr("Inclure les montants versés")}</span>
          </label>
          <Action label={tr("Créer une attestation")} run={async () => setOpen(await api<Attestation>("/me/attestations", { includeAmounts: withAmounts }))} />
        </>
      )}
      {issued.data.length > 0 && <h2>{tr("Mes attestations")}</h2>}
      {issued.data.map((a) => (
        <button className="turn" key={a.id} onClick={() => setOpen(a)}>
          <b>{spell(a.code)}</b>
          <small>
            {tr("{1} · jusqu'au {2}", VALIDITY[a.status], dateTime(a.expiresAt))}
          </small>
        </button>
      ))}
    </>
  );
}

function Card({ a, close }: { a: Attestation; close: () => Promise<void> }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    void QRCode.toDataURL(a.qrPayload, { width: 440, margin: 1 }).then(setQr);
  }, [a]);
  const text = tr("Attestation de régularité Mchango de {1} : code {2}, valable jusqu'au {3}. Vérification dans l'application Mchango.", a.content.holder.fullName, spell(a.code), dateTime(a.expiresAt));
  return (
    <>
      <h1>{a.content.holder.fullName}</h1>
      <p>
        {tr("{1} · émise le {2}", VALIDITY[a.status], dateTime(a.issuedAt))}
      </p>
      <StatsCard stats={a.content} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img className="qr" src={qr} alt={tr("QR code de l'attestation")} />}
      <p className="code">{spell(a.code)}</p>
      <small>
        {tr("Valable jusqu'au {1} · empreinte {2}…", dateTime(a.expiresAt), a.contentHash.slice(0, 16))}
      </small>
      <p>{tr("Cotisations déclarées par ce membre et confirmées par leurs bénéficiaires. Ni score de crédit ni garantie.")}</p>
      {a.status === "valid" && (
        <>
          <Action
            label={tr("Partager l'attestation")}
            run={async () => {
              if (navigator.share) await navigator.share({ text }).catch(() => {});
              else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
            }}
          />
          <Action
            secondary
            label={tr("Retirer l'attestation")}
            run={async () => {
              if (!window.confirm(tr("Retirer cette attestation ? Cela ne peut pas être annulé."))) return;
              await api(`/me/attestations/${a.id}/revoke`, {});
              await close();
            }}
          />
        </>
      )}
      <button className="link" onClick={close}>
        {tr("Mes attestations")}
      </button>
    </>
  );
}
