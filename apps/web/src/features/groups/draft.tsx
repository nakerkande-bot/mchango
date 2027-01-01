"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { confirmBiometric, confirmPin } from "@/lib/auth";
import { amount, date, FREQUENCY, paydayLabel, percent } from "@/lib/format";
import type { Group } from "@/lib/types";
import { useBiometric } from "@/features/auth/biometric";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Form, PinField } from "@/components/ui";
import { Action } from "@/components/ui-extra";
import { CollectionNumbers, CollectionWarning } from "./collection";
import { Invite } from "./invite";
import { DeleteGroup, EditGroup } from "./manage";

/** Onglet « Préparation » : les membres, l'ordre des tours, le règlement à signer, puis le démarrage. */
export function Draft({ g, userId, reload }: { g: Group; userId: string; reload: () => Promise<void> }) {
  const president = g.myRole === "president";
  const me = g.members.find((m) => m.userId === userId);
  const ordered = g.members.length >= 2 && g.members.every((m) => m.turnOrder !== null);
  const collects = g.payoutMode === "president";
  // Une tontine relancée repart sans numéro : le président le redonne avant les signatures
  const numberMissing = collects && g.collectionAccounts.length === 0;
  const members = [...g.members].sort((a, b) => (a.turnOrder ?? 999) - (b.turnOrder ?? 999));
  const signed = (id: string) => g.terms?.signedBy.includes(id) ?? false;
  const [pin, setPin] = useState("");
  const biometric = useBiometric();
  const sign = async () => {
    try {
      await api(`/groups/${g.id}/sign`, { termsHash: g.terms!.hash });
    } finally {
      setPin("");
      await reload();
    }
  };
  const [editing, setEditing] = useState(false);

  const rules = [amount(g.contributionAmountMinor, g.currency), FREQUENCY[g.frequency].toLowerCase(), date(g.startDate), g.presidentFeeBps ? tr("{1} de la mise", percent(g.presidentFeeBps)) : tr("aucune")];

  async function move(index: number, step: number) {
    const ids = members.map((m) => m.membershipId);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    await api(`/groups/${g.id}/turn-order`, { membershipIds: ids }, "PUT");
    await reload();
  }

  return (
    <>
      <p>{tr("Premier tour : {1}", date(g.startDate))}</p>
      <h2>
        {tr("Membres ({1} sur {2})", g.members.length, g.maxMembers)}
      </h2>
      {members.map((m, i) => (
        <PersonCard
          key={m.membershipId}
          name={m.fullName}
          photo={m.photo}
          badge={m.turnOrder}
          details={[[m.role === "president" && tr("Président(e)"), m.phone].filter(Boolean).join(" · ")]}
          pill={
            signed(m.membershipId) ? (
              <Pill icon="checkFill" tone="active">
                {tr("a signé")}
              </Pill>
            ) : (
              <Pill icon="waiting" tone="">
                {tr("n'a pas signé")}
              </Pill>
            )
          }
          aside={
            president &&
            g.members.length >= 2 && (
              <span className="moves">
                {i > 0 && <Action secondary label={<Icon name="up" size={20} />} name={tr("Monter {1}", m.fullName)} run={() => move(i, -1)} />}
                {i < members.length - 1 && <Action secondary label={<Icon name="down" size={20} />} name={tr("Descendre {1}", m.fullName)} run={() => move(i, 1)} />}
              </span>
            )
          }
        />
      ))}

      {president && (
        <>
          <Invite groupId={g.id} />
          {g.members.length >= 2 && (
            <Action
              secondary
              label={tr("Tirer l'ordre au sort")}
              run={async () => {
                await api(`/groups/${g.id}/turn-order/draw`, {});
                await reload();
              }}
            />
          )}
        </>
      )}

      {president &&
        (editing ? (
          <EditGroup
            g={g}
            done={async () => {
              await reload();
              setEditing(false);
            }}
          />
        ) : (
          <button className="secondary" onClick={() => setEditing(true)}>
            {tr("Modifier la tontine")}
          </button>
        ))}
      {g.canDelete && !editing && <DeleteGroup g={g} />}

      {numberMissing && (
        <p className="warning">
          {president ? tr("Touchez « Modifier la tontine » et donnez votre numéro Mobile Money : sans lui, personne ne peut signer.") : tr("Le règlement pourra être signé quand le président aura donné son numéro Mobile Money.")}
        </p>
      )}
      {!ordered && <p>{tr("Le règlement pourra être signé quand l'ordre des tours sera fixé (au moins 2 membres).")}</p>}
      {ordered && !numberMissing && g.terms && me && !signed(me.membershipId) && (
        <Form
          submit={tr("Signer le règlement")}
          action={async () => {
            await confirmPin(pin);
            await sign();
          }}
        >
          <h2>{tr("Règlement à signer")}</h2>
          <p>
            {collects
              ? tr("{1}, {2}, à partir du {3}, payé au président, qui remet la somme au bénéficiaire du tour, dans l'ordre ci-dessus. Part du président : {4}.", ...rules)
              : tr("{1}, {2}, à partir du {3}, payé directement au bénéficiaire du tour, dans l'ordre ci-dessus. Part du président : {4}.", ...rules)}
            {g.payday && <>{" "}{tr("Jour de paie : {1}.", paydayLabel(g.payday, g.paydayShift))}</>}
          </p>
          {collects && (
            <>
              <CollectionNumbers accounts={g.collectionAccounts} />
              <CollectionWarning president={g.members.find((m) => m.role === "president")?.fullName} mine={president} />
            </>
          )}
          <PinField label={tr("Confirmez avec votre PIN")} value={pin} onChange={setPin} />
          {biometric.enabled && (
            <Action
              secondary
              label={tr("Utiliser mon empreinte")}
              run={async () => {
                await confirmBiometric();
                await sign();
              }}
            />
          )}
        </Form>
      )}

      {president && ordered && !numberMissing && (
        <Action
          label={tr("Démarrer la tontine")}
          run={async () => {
            await api(`/groups/${g.id}/start`, {});
            await reload();
          }}
        />
      )}
      {!president && (
        <>
          <p>{tr("En attente du démarrage par le président.")}</p>
          <Action
            secondary
            label={tr("Je ne participe pas")}
            run={async () => {
              if (!window.confirm(tr("Quitter « {1} » ? Vous ne pourrez pas revenir dans cette tontine.", g.name))) return;
              await api(`/groups/${g.id}/leave`, {});
              window.location.hash = "";
            }}
          />
        </>
      )}
    </>
  );
}
