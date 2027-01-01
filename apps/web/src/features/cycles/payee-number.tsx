"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { METHODS } from "@/lib/format";
import type { CollectionAccount } from "@/lib/types";
import { Icon } from "@/components/icons";

type Props = { phone: string; /** Au-dessus du numéro ; « Son numéro » si absent. */ label?: string; /** Nom inscrit sur le compte. */ holder?: string };

/** Le numéro à qui envoyer l'argent, avec « Copier » : on ne le recopie pas à la main. */
export function PayeeNumber({ phone, label, holder }: Props) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="number">
      <span>
        <small role="status">{copied ? tr("Numéro copié.") : (label ?? tr("Son numéro"))}</small>
        <b>{phone}</b>
        {holder && <small>{tr("Au nom de {1}", holder)}</small>}
      </span>
      <button
        type="button"
        className="link"
        onClick={async () => {
          // Navigateur qui refuse : le numéro reste affiché et se sélectionne à la main
          await navigator.clipboard.writeText(phone).then(() => setCopied(true), () => {});
        }}
      >
        <Icon name="copy" size={20} /> {tr("Copier")}
      </button>
    </div>
  );
}

/** Les numéros du président qui collecte : ceux où payer, et rien d'autre (spec/president-collecteur.md). */
export function PresidentNumbers({ accounts }: { accounts: CollectionAccount[] }) {
  if (!accounts.length) return <p className="warning">{tr("Le président n'a pas de numéro valable en ce moment : payez-le seulement en espèces.")}</p>;
  return (
    <>
      {accounts.map((a) => (
        <div key={a.id}>
          <PayeeNumber phone={a.phone} label={METHODS[a.operator]} holder={a.holderName} />
          {a.acceptedByMe === false && (
            <p className="warning">{tr("Ce numéro est nouveau et vous ne l'avez pas accepté. Appelez le président avant de payer dessus.")}</p>
          )}
        </div>
      ))}
      <p>
        <b>{tr("Vérifiez le nom avant d'envoyer.")}</b>
      </p>
    </>
  );
}
