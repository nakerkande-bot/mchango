"use client";

import { useState } from "react";
import { tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { confirmBiometric, confirmPin } from "@/lib/auth";
import { emptyNumber, payoutBody } from "@/lib/collection";
import { METHODS } from "@/lib/format";
import type { CollectionAccount, CollectionProposal, Group } from "@/lib/types";
import { useBiometric } from "@/features/auth/biometric";
import { Form, PinField } from "@/components/ui";
import { Action } from "@/components/ui-extra";
import { CollectionNumbers } from "./collection";
import { checkPayout, NumberFields } from "./payout";

type Props = { group: Group; changed: () => Promise<void> };

/** Les numéros du président, ceux qu'il a perdus, et leur remplacement (spec/president-collecteur.md). */
export function PresidentAccounts({ group: g, changed }: Props) {
  const canLose = g.myRole === "president" && (g.status === "active" || g.status === "suspended");
  return (
    <>
      {g.collectionAccounts.map((a) => (
        <div key={a.id}>
          <CollectionNumbers accounts={[a]} />
          {canLose && <LoseNumber group={g} account={a} changed={changed} />}
        </div>
      ))}
      {/* Une proposition en attente rappelle déjà l'ancien numéro */}
      {!g.collectionProposal && g.lostCollectionAccounts?.map((l) => (
        <p key={l.operator + l.phone + l.lostAt} className="warning">
          {tr("Numéro perdu, ne payez plus dessus : {1}, {2}", METHODS[l.operator], l.phone)}
        </p>
      ))}
      <Replacement group={g} changed={changed} />
    </>
  );
}

/** Onglet « Tour » : seulement ce qui attend une réponse, ou l'absence de tout numéro. */
export function ReplacementAlert({ group: g, changed }: Props) {
  if (g.status !== "active" || g.payoutMode !== "president") return null;
  return g.collectionProposal || !g.collectionAccounts.length ? <Replacement group={g} changed={changed} /> : null;
}

function Replacement({ group: g, changed }: Props) {
  if (g.status !== "active") return null;
  if (g.collectionProposal) return <Proposal group={g} proposal={g.collectionProposal} changed={changed} />;
  return g.myRole === "president" && !!g.collectionNumbersMissing ? <Propose group={g} changed={changed} /> : null;
}

/** Président : retirer un numéro perdu, avec son PIN. Sans retour possible. */
function LoseNumber({ group: g, account, changed }: Props & { account: CollectionAccount }) {
  const [asking, setAsking] = useState(false);
  const [pin, setPin] = useState("");
  const biometric = useBiometric();
  const lose = async () => {
    try {
      await api(`/groups/${g.id}/collection-accounts/${account.id}/lost`, {});
      await changed();
    } finally {
      setPin("");
    }
  };
  if (!asking)
    return (
      <button type="button" className="link" onClick={() => setAsking(true)}>
        {tr("J'ai perdu ce numéro")}
      </button>
    );
  return (
    <div className="warning danger">
      <b>{tr("Retirer le numéro {1} ?", account.phone)}</b>
      <p>{tr("Il est retiré tout de suite et pour toujours : plus personne ne pourra payer dessus. Ensuite, vous pourrez proposer un autre numéro.")}</p>
      <Form
        submit={tr("Retirer ce numéro")}
        action={async () => {
          await confirmPin(pin);
          await lose();
        }}
      >
        <PinField label={tr("Confirmez avec votre PIN")} value={pin} onChange={setPin} />
      </Form>
      {biometric.enabled && (
        <Action
          secondary
          label={tr("Utiliser mon empreinte")}
          run={async () => {
            await confirmBiometric();
            await lose();
          }}
        />
      )}
      <button type="button" className="link" onClick={() => setAsking(false)}>
        {tr("Annuler")}
      </button>
    </div>
  );
}

/** Président : après une perte, un nouveau numéro, soumis aux autres membres. */
function Propose({ group: g, changed }: Props) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(() => emptyNumber(g.collectionAccounts));
  return (
    <div className="card">
      <b>{tr("Proposer un nouveau numéro")}</b>
      <p>{tr("Il servira quand plus de la moitié des autres membres l'auront accepté. En attendant, ils ne peuvent pas payer dessus.")}</p>
      {!g.collectionAccounts.length && <p>{tr("Vous n'avez plus de numéro : pour l'instant, les membres peuvent seulement payer en espèces.")}</p>}
      {open ? (
        <Form
          submit={tr("Proposer ce numéro")}
          action={async () => {
            checkPayout("president", [number]);
            await api(`/groups/${g.id}/collection-account-proposals`, payoutBody("president", [number]).collectionAccounts![0]);
            await changed();
          }}
        >
          <NumberFields title={tr("Nouveau numéro")} number={number} change={(part) => setNumber({ ...number, ...part })} used={g.collectionAccounts.map((a) => a.operator)} />
        </Form>
      ) : (
        <button type="button" className="primary" onClick={() => setOpen(true)}>
          {tr("Proposer un nouveau numéro")}
        </button>
      )}
    </div>
  );
}

/** Le nouveau numéro et les accords reçus. Le président attend ; chaque autre membre répond une fois. */
function Proposal({ group: g, proposal: p, changed }: Props & { proposal: CollectionProposal }) {
  const [called, setCalled] = useState(false);
  const mine = g.myRole === "president";
  const president = g.members.find((m) => m.role === "president")?.fullName ?? tr("le président");
  const answer = async (decision: "accept" | "refuse") => {
    await api(`/collection-account-proposals/${p.id}/decisions`, { decision });
    await changed();
  };
  return (
    <div className="card">
      <b>{mine ? tr("Vous avez proposé un nouveau numéro") : tr("{1} propose un nouveau numéro", president)}</b>
      {g.lostCollectionAccounts?.map((l) => (
        <p key={l.operator + l.phone + l.lostAt}>{tr("Ancien numéro, perdu : {1}, {2}", METHODS[l.operator], l.phone)}</p>
      ))}
      <CollectionNumbers accounts={[p]} />
      <p>{tr("Accords reçus : {1}. Il en faut {2}.", p.accepted, p.needed)}</p>
      {!mine && <p>{tr("Ne payez pas encore sur ce numéro.")}</p>}
      {mine && <p>{tr("Appelez les membres pour leur dire que ce numéro est bien le vôtre.")}</p>}
      {!mine && p.myDecision && <p>{p.myDecision === "accept" ? tr("Vous avez accepté ce numéro.") : tr("Vous avez refusé ce numéro.")}</p>}
      {!mine && !p.myDecision && (
        <>
          <p className="warning">{tr("Appelez {1} avant d'accepter. Un voleur pourrait proposer son propre numéro.", president)}</p>
          <label className="check">
            <input type="checkbox" checked={called} onChange={(e) => setCalled(e.target.checked)} /> {tr("J'ai appelé {1} : c'est bien son numéro.", president)}
          </label>
          <Action
            label={tr("J'accepte ce numéro")}
            run={async () => {
              if (!called) throw new Error(tr("Appelez d'abord, puis cochez la case."));
              await answer("accept");
            }}
          />
          <Action secondary label={tr("Je refuse")} run={() => answer("refuse")} />
        </>
      )}
    </div>
  );
}
