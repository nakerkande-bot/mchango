"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api, upload } from "@/lib/api";
import { amount, METHODS, parseAmount } from "@/lib/format";
import { shrink } from "@/lib/photos";
import { type Offer, OFFER_STATUS } from "@/lib/purchases";
import { OfferCard } from "./offers";
import { Field, Form } from "@/components/ui";
import { Action, Select, Status, useLoad } from "@/components/ui-extra";

interface MerchantOrder {
  id: string;
  title: string;
  quantity: number;
  unitLabel: string;
  pickupName: string;
  status: string;
  currency: string;
  amountDueMinor: number;
  pickupCode: string;
  paymentStatus: string | null;
  paymentMethod: string | null;
  paymentTxReference: string | null;
}

/** Espace boutique : réservé à ses employés (vérifié par l'API à chaque appel). */
export function Merchant({ id, go }: { id: string; go: (to: string) => void }) {
  const orders = useLoad<MerchantOrder[]>(`/merchants/${id}/orders`);
  const offers = useLoad<Offer[]>(`/merchants/${id}/offers`);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const typed = search.trim().toUpperCase();
  return (
    <>
      <h1>{tr("Ma boutique")}</h1>
      <h2>{tr("Comptoir")}</h2>
      <Field label={tr("Code ou nom de retrait")} value={search} onChange={(e) => setSearch(e.target.value)} />
      {!orders.data && <Status error={orders.error} reload={orders.reload} />}
      {orders.data?.length === 0 && <p>{tr("Rien à encaisser ni à remettre.")}</p>}
      {orders.data
        ?.filter((o) => !typed || o.pickupCode.toUpperCase().includes(typed) || o.pickupName.toUpperCase().includes(typed))
        .map((o) => <Counter key={o.id} merchant={id} order={o} changed={orders.reload} />)}

      <h2>{tr("Mes offres")}</h2>
      {creating ? (
        <Create
          merchant={id}
          done={async () => {
            setCreating(false);
            await offers.reload();
          }}
        />
      ) : (
        <button className="secondary" onClick={() => setCreating(true)}>
          {tr("Créer une offre")}
        </button>
      )}
      {offers.data?.map((o) => (
        <div key={o.id}>
          <OfferCard offer={o} onClick={() => o.status !== "draft" && go(`o/${o.id}`)} />
          <small>{OFFER_STATUS[o.status]}</small>
          {o.status === "draft" && (
            <Action
              label={tr("Publier")}
              run={async () => {
                await api(`/merchants/${id}/offers/${o.id}/publish`, {});
                await offers.reload();
              }}
            />
          )}
          {(o.status === "draft" || o.status === "open") && (
            <Action
              secondary
              label={tr("Retirer l'offre")}
              run={async () => {
                if (!window.confirm(tr("Retirer « {1} » et annuler ses réservations ?", o.title))) return;
                await api(`/merchants/${id}/offers/${o.id}/cancel`, {});
                await offers.reload();
              }}
            />
          )}
        </div>
      ))}
    </>
  );
}

function Counter({ merchant, order: o, changed }: { merchant: string; order: MerchantOrder; changed: () => Promise<void> }) {
  const [method, setMethod] = useState("cash");
  const [tx, setTx] = useState("");
  const [code, setCode] = useState("");
  const base = `/merchants/${merchant}/orders/${o.id}`;
  return (
    <div className="card">
      <b>
        {o.pickupName} · {o.quantity} × {o.unitLabel}
      </b>
      <small>
        {o.title} · {amount(Number(o.amountDueMinor), o.currency)} · {o.status === "paid" ? tr("Payée") : tr("À encaisser")}
      </small>
      {o.status === "ready" && o.paymentStatus === "declared" ? (
        <>
          <p className="warning">{tr("Le client dit avoir payé : vérifiez avant de confirmer.")}</p>
          <b>{[METHODS[o.paymentMethod ?? ""], o.paymentTxReference].filter(Boolean).join(" · ")}</b>
          <Action
            label={tr("Encaisser")}
            run={async () => {
              await api(`${base}/confirm-payment`, { method: o.paymentMethod ?? "cash", ...(o.paymentTxReference ? { txReference: o.paymentTxReference } : {}) });
              await changed();
            }}
          />
        </>
      ) : o.status === "ready" ? (
        <Form
          submit={tr("Encaisser")}
          action={async () => {
            if (method !== "cash" && !tx.trim()) throw new Error(tr("Saisissez l'ID de la transaction."));
            await api(`${base}/confirm-payment`, { method, ...(method === "cash" ? {} : { txReference: tx.trim() }) });
            await changed();
          }}
        >
          <Select label={tr("Moyen de paiement")} value={method} onChange={setMethod} options={Object.entries(METHODS)} />
          {method !== "cash" && <Field label={tr("ID de la transaction")} value={tx} onChange={(e) => setTx(e.target.value)} />}
        </Form>
      ) : (
        <Form
          submit={tr("Remettre")}
          action={async () => {
            await api(`${base}/confirm-pickup`, { pickupCode: code.trim().toUpperCase() });
            await changed();
          }}
        >
          <Field label={tr("Code présenté par le client")} required autoCapitalize="characters" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} />
        </Form>
      )}
    </div>
  );
}

function Create({ merchant, done }: { merchant: string; done: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [unit, setUnit] = useState(tr("sac de 25 kg"));
  const [currency, setCurrency] = useState("CDF");
  const [regular, setRegular] = useState("");
  const [ends, setEnds] = useState("");
  const [hours, setHours] = useState("72");
  const [tiers, setTiers] = useState([{ quantity: "", price: "" }]);
  const [files, setFiles] = useState<File[]>([]);
  // Le brouillon créé est gardé : si une photo échoue, on ne le crée pas une deuxième fois
  const [draft, setDraft] = useState<string | null>(null);
  const [sent, setSent] = useState(0);

  return (
    <Form
      submit={tr("Enregistrer le brouillon")}
      action={async () => {
        const money = (text: string) => {
          const minor = parseAmount(text, currency);
          if (!minor) throw new Error(tr("Prix invalide."));
          return minor;
        };
        if (files.length > 4) throw new Error(tr("4 photos au plus."));
        let id = draft;
        if (!id) {
          const offer = await api<{ id: string }>(`/merchants/${merchant}/offers`, {
            title,
            unitLabel: unit,
            currency,
            regularPriceMinor: money(regular),
            endsAt: new Date(ends).toISOString(),
            pickupWindowHours: Number(hours),
            tiers: tiers.map((t) => ({ minQuantity: Number(t.quantity), unitPriceMinor: money(t.price) })),
          });
          id = offer.id;
          setDraft(id);
        }
        for (let i = sent; i < files.length; i++) {
          await upload(`/merchants/${merchant}/offers/${id}/photos`, await shrink(files[i], 1280));
          setSent(i + 1);
        }
        await done();
      }}
    >
      <Field label={tr("Produit")} required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Field label={tr("Unité vendue")} required maxLength={40} value={unit} onChange={(e) => setUnit(e.target.value)} />
      <Select label={tr("Devise")} value={currency} onChange={setCurrency} options={[["CDF", tr("Francs congolais (FC)")], ["USD", tr("Dollars ($)")]]} />
      <Field label={tr("Prix habituel")} inputMode="decimal" required value={regular} onChange={(e) => setRegular(e.target.value)} />
      <Field label={tr("Fin des réservations")} type="datetime-local" required value={ends} onChange={(e) => setEnds(e.target.value)} />
      <Field label={tr("Délai de retrait (heures)")} type="number" min={24} max={336} required value={hours} onChange={(e) => setHours(e.target.value)} />
      {tiers.map((t, i) => (
        <div className="pair" key={i}>
          <Field label={tr("À partir de")} type="number" min={1} required value={t.quantity} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
          <Field label={tr("Prix par unité")} inputMode="decimal" required value={t.price} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
        </div>
      ))}
      {tiers.length < 5 && (
        <button type="button" className="link" onClick={() => setTiers([...tiers, { quantity: "", price: "" }])}>
          {tr("Ajouter un palier")}
        </button>
      )}
      <label className="field">
        <span>{tr("Photos (4 au plus)")}</span>
        <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
      </label>
    </Form>
  );
}
