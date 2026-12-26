"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { confirmBiometric, confirmPin } from "@/lib/auth";
import { amount, date, FREQUENCY, paydayLabel, percent, STATUS } from "@/lib/format";
import type { Group } from "@/lib/types";
import { useBiometric } from "@/features/auth/biometric";
import { Cycles } from "@/features/cycles/cycles";
import { GoalSection } from "@/features/goals/goal";
import { Closed, EditGroup } from "./manage";
import { Proposals } from "@/features/purchases/offers";
import { Scores } from "@/features/scores/scores";
import { Icon } from "@/components/icons";
import { PersonCard, Pill } from "@/components/person";
import { Form, PinField } from "@/components/ui";
import { Action, Status, useLoad } from "@/components/ui-extra";

/** `turn` : le tour à ouvrir directement (menu « À vérifier »). */
export function GroupScreen({ id, userId, turn }: { id: string; userId: string; turn?: number }) {
  const { data: g, error, reload } = useLoad<Group>(`/groups/${id}`);
  if (!g) return <Status error={error} reload={reload} />;
  return (
    <>
      <h1>{g.name}</h1>
      <p>
        <span className={`pill ${g.status}`}>{STATUS[g.status] ?? g.status}</span> {FREQUENCY[g.frequency]} :{" "}
        {amount(g.contributionAmountMinor, g.currency)}
        {g.presidentFeeBps > 0 && tr(" · part du président {1}", percent(g.presidentFeeBps))}
      </p>
      {g.payday && <p>{tr("Jour de paie : {1}", paydayLabel(g.payday, g.paydayShift))}</p>}
      {error && <Status error={error} reload={reload} />}
      <a className="link" href={`#h/${g.id}`}>
        {tr("Voir l'historique vérifié")}
      </a>
      {g.status === "closed" && <Closed g={g} />}
      {g.status === "draft" ? <Draft g={g} userId={userId} reload={reload} /> : <Cycles group={g} turn={turn} />}
      <Scores group={g} />
      <Proposals groupId={g.id} />
      {g.status !== "closed" && <GoalSection groupId={g.id} currency={g.currency} />}
    </>
  );
}

function Draft({ g, userId, reload }: { g: Group; userId: string; reload: () => Promise<void> }) {
  const president = g.myRole === "president";
  const me = g.members.find((m) => m.userId === userId);
  const ordered = g.members.length >= 2 && g.members.every((m) => m.turnOrder !== null);
  const members = [...g.members].sort((a, b) => (a.turnOrder ?? 999) - (b.turnOrder ?? 999));
  const signed = (id: string) => g.terms?.signedBy.includes(id) ?? false;
  const [invite, setInvite] = useState<{ code: string; shareText: string } | null>(null);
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
          <Action
            secondary
            label={tr("Inviter des membres")}
            run={async () => setInvite(await api(`/groups/${g.id}/invitations`, {}))}
          />
          {invite && (
            <div className="card">
              <p className="code">{invite.code}</p>
              <p>{invite.shareText}</p>
              <a className="link" href={`https://wa.me/?text=${encodeURIComponent(invite.shareText)}`} target="_blank" rel="noreferrer">
                {tr("Envoyer sur WhatsApp")}
              </a>
            </div>
          )}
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

      {!ordered && <p>{tr("Le règlement pourra être signé quand l'ordre des tours sera fixé (au moins 2 membres).")}</p>}
      {ordered && g.terms && me && !signed(me.membershipId) && (
        <Form
          submit={tr("Signer le règlement")}
          action={async () => {
            await confirmPin(pin);
            await sign();
          }}
        >
          <h2>{tr("Règlement à signer")}</h2>
          <p>
            {tr("{1}, {2}, à partir du {3}, payé directement au bénéficiaire du tour, dans l'ordre ci-dessus. Part du président : {4}.", amount(g.contributionAmountMinor, g.currency), FREQUENCY[g.frequency].toLowerCase(), date(g.startDate), g.presidentFeeBps ? tr("{1} de la mise", percent(g.presidentFeeBps)) : tr("aucune"))}
            {g.payday && <>{" "}{tr("Jour de paie : {1}.", paydayLabel(g.payday, g.paydayShift))}</>}
          </p>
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

      {president && ordered && (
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
