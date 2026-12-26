"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { amount, METHODS } from "@/lib/format";
import { parseSms, type PaymentSms } from "@/lib/sms";
import { Icon } from "./icons";
import { Listen } from "./listen";
import { Action } from "./ui-extra";

type Props = { amountMinor: number; currency: string; to: string; /** « Oui, c'est ça » : la déclaration part. */ onYes: (sms: PaymentSms) => Promise<void> };

/**
 * « J'ai payé » rempli avec le SMS de l'opérateur. Un navigateur n'a pas le droit de lire les SMS :
 * on le colle d'un bouton (sur Android, l'app mobile le trouve seule). Le texte ne quitte pas l'appareil.
 */
export function SmsPaste({ amountMinor, currency, to, onYes }: Props) {
  const [found, setFound] = useState<PaymentSms | null>(null);
  const [note, setNote] = useState("");
  const [manual, setManual] = useState(false);

  function read(text: string) {
    const sms = parseSms(text);
    setFound(null);
    if (!sms) return setNote(tr("Aucun ID de transaction trouvé dans ce texte."));
    if (sms.kind === "withdrawal" || sms.kind === "received") return setNote(tr("Ce SMS est un retrait ou un argent reçu, pas votre envoi."));
    setNote("");
    setFound(sms);
  }

  const same = found?.amountMinor === amountMinor && found?.currency === currency;
  const title = tr("Remplir tout seul avec le SMS du paiement");
  const how = tr("Copiez le SMS de votre opérateur, puis touchez « Coller le SMS ». Le SMS reste sur votre appareil.");
  return (
    <div className={`card sms ${found && same ? "good" : ""}`}>
      <div className="line">
        <span className="bubble">
          <Icon name={found && same ? "verify" : "sms"} />
        </span>
        <b>{found ? tr("Paiement trouvé : {1}", found.amountMinor === null ? tr("montant non lu") : amount(found.amountMinor, found.currency)) : title}</b>
        <Listen round parts={found ? [tr("Avez-vous payé {1} avec ce SMS ?", to)] : [title, how]} />
      </div>
      {found ? (
        <>
          <p>
            {found.method ? `${METHODS[found.method]} · ` : ""}ID {found.id}
          </p>
          {!same && <p className="warning">{tr("Le montant du SMS n'est pas celui à payer ({1}) : vérifiez.", amount(amountMinor, currency))}</p>}
          <b>{tr("Avez-vous payé {1} avec ce SMS ?", to)}</b>
          <Action label={tr("Oui, c'est ça")} run={() => onYes(found)} />
          <button type="button" className="link" onClick={() => setFound(null)}>
            {tr("Non, un autre SMS")}
          </button>
        </>
      ) : (
        <>
          <p>{how}</p>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              try {
                read(await navigator.clipboard.readText());
              } catch {
                // Navigateur qui refuse l'accès au presse-papiers : on colle à la main
                setManual(true);
              }
            }}
          >
            {tr("Coller le SMS")}
          </button>
          {manual && (
            <label className="field">
              <span>{tr("Collez le SMS ici")}</span>
              <textarea rows={3} onChange={(e) => e.target.value && read(e.target.value)} />
            </label>
          )}
          {note && <p role="status">{note}</p>}
        </>
      )}
    </div>
  );
}
