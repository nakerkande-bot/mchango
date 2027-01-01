"use client";

import { tr } from "@/lib/i18n";
import { METHODS } from "@/lib/format";
import { Icon } from "@/components/icons";

type Shown = { operator: string; phone: string; /** Absent de l'aperçu avant de rejoindre. */ holderName?: string };

/** Le ou les numéros où les membres paieront, avec l'opérateur et le nom du compte. */
export function CollectionNumbers({ accounts }: { accounts: Shown[] }) {
  return accounts.map((a) => (
    <div className="number" key={a.operator + a.phone}>
      <span>
        <small>{METHODS[a.operator]}</small>
        <b>{a.phone}</b>
        {a.holderName && <small>{tr("Au nom de {1}", a.holderName)}</small>}
      </span>
    </div>
  ));
}

/** Le risque, dit avant de s'engager : au membre, ou au président lui-même (`mine`). */
export function CollectionWarning({ president, mine }: { president: string | null | undefined; mine?: boolean }) {
  return (
    <div className="warning line">
      <Icon name="warningFill" />
      <span>
        {mine
          ? tr("L'argent passera par vous. Vous devrez le remettre à chaque tour, et tout le groupe verra si c'est fait.")
          : tr("L'argent passe par {1}. S'il ne le remet pas, Mchango ne peut pas le rembourser.", president ?? tr("le président"))}
      </span>
    </div>
  );
}
