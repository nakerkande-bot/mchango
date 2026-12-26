"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { API_URL, api } from "@/lib/api";
import { amount, dateTime, METHODS } from "@/lib/format";
import type { Proposal } from "@/lib/invitations";
import { isOpen, type Offer, OFFER_STATUS, type Order, ORDER_STATUS, price } from "@/lib/purchases";
import type { Group } from "@/lib/types";
import { SmsPaste } from "@/components/sms-paste";
import { Field, Form } from "@/components/ui";
import { Action, Select, Status, useLoad } from "@/components/ui-extra";

export function OfferCard({ offer: o, onClick }: { offer: Offer; onClick: () => void }) {
  return (
    <button className="card open" onClick={onClick}>
      {o.photos?.[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="photo" src={API_URL + o.photos[0]} alt="" loading="lazy" />
      )}
      <h3>{o.title}</h3>
      <b>{amount(price(o), o.currency)}</b> / {o.unitLabel} <s>{amount(Number(o.regularPriceMinor), o.currency)}</s>
      <Progress offer={o} />
      <small>
        {o.merchantName} · {o.commune} · {isOpen(o) ? tr("jusqu'au {1}", dateTime(o.endsAt)) : (OFFER_STATUS[o.status] ?? o.status)}
      </small>
    </button>
  );
}

function Progress({ offer: o }: { offer: Offer }) {
  const next = o.tiers.find((t) => t.minQuantity > o.confirmedUnits);
  const goal = next?.minQuantity ?? o.thresholdUnits;
  return (
    <>
      <progress max={goal || 1} value={Math.min(o.confirmedUnits, goal)} />
      <small>
        {tr("{1} réservé(s){2}", o.confirmedUnits, o.confirmedUnits < o.thresholdUnits
          ? tr(" · encore {1} pour que l'achat ait lieu", o.thresholdUnits - o.confirmedUnits)
          : next
            ? tr(" · encore {1} pour payer {2}", next.minQuantity - o.confirmedUnits, amount(next.unitPriceMinor, o.currency))
            : tr(" · meilleur prix atteint"))}
      </small>
    </>
  );
}

export function Offers({ go }: { go: (to: string) => void }) {
  const zones = useLoad<{ id: string; city: string; commune: string }[]>("/zones");
  const [zone, setZone] = useState("");
  return (
    <>
      <h1>{tr("Achats groupés")}</h1>
      <p>{tr("Avec ton groupe, achète moins cher. Tu paies à la boutique : Mchango ne touche pas ton argent.")}</p>
      <button className="secondary" onClick={() => go("orders")}>
        {tr("Mes commandes")}
      </button>
      {zones.data && (
        <Select label={tr("Zone de retrait")} value={zone} onChange={setZone} options={[["", tr("Toutes les zones")], ...zones.data.map((z) => [z.id, `${z.commune}, ${z.city}`] as [string, string])]} />
      )}
      <OfferList key={zone} path={zone ? `/offers?zoneId=${zone}` : "/offers"} go={go} />
    </>
  );
}

function OfferList({ path, go }: { path: string; go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Offer[]>(path);
  if (!data) return <Status error={error} reload={reload} />;
  if (!data.length) return <p>{tr("Aucune offre ouverte pour le moment.")}</p>;
  return data.map((o) => <OfferCard key={o.id} offer={o} onClick={() => go(`o/${o.id}`)} />);
}

export function OfferScreen({ id, name, go }: { id: string; name: string; go: (to: string) => void }) {
  const offer = useLoad<Offer>(`/offers/${id}`);
  const orders = useLoad<Order[]>("/me/orders");
  const o = offer.data;
  if (!o || !orders.data) return <Status error={offer.error ?? orders.error} reload={() => Promise.all([offer.reload(), orders.reload()])} />;
  const mine = orders.data.find((x) => x.offerId === id && x.status !== "cancelled" && x.status !== "expired");
  const refresh = async () => {
    await Promise.all([offer.reload(), orders.reload()]);
  };

  return (
    <>
      {o.photos && o.photos.length > 0 && (
        <div className="photos">
          {o.photos.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={API_URL + p} alt={o.title} />
          ))}
        </div>
      )}
      <h1>{o.title}</h1>
      {o.description && <p>{o.description}</p>}
      <p className="code">{amount(price(o), o.currency)}</p>
      <p>
        {tr("par {1}, au lieu de {2}", o.unitLabel, amount(Number(o.regularPriceMinor), o.currency))}
      </p>
      <Progress offer={o} />
      <ul>
        {o.tiers.map((t) => (
          <li key={t.minQuantity}>
            {tr("À partir de {1} : {2}", t.minQuantity, amount(t.unitPriceMinor, o.currency))}
          </li>
        ))}
      </ul>
      <p>
        {tr("Retrait chez {1}, {2}, {3}. {4}", o.merchantName, o.merchantAddress, o.commune, isOpen(o) ? tr("Réservations jusqu'au {1}.", dateTime(o.endsAt)) : tr("Offre {1}.", (OFFER_STATUS[o.status] ?? o.status).toLowerCase()))}
      </p>

      {mine ? (
        <MyOrder order={mine} changed={refresh} />
      ) : (
        isOpen(o) && <Reserve offer={o} name={name} done={refresh} />
      )}

      {isOpen(o) && <Share offer={o} />}
      <Discussion id={id} />
      <button className="link" onClick={() => go("orders")}>
        {tr("Mes commandes")}
      </button>
    </>
  );
}

function Reserve({ offer, name, done }: { offer: Offer; name: string; done: () => Promise<void> }) {
  const [quantity, setQuantity] = useState("1");
  const [pickupName, setPickupName] = useState(name);
  const [offlineId] = useState(() => crypto.randomUUID());
  return (
    <Form
      submit={tr("Réserver")}
      action={async () => {
        await api(`/offers/${offer.id}/orders`, { quantity: Number(quantity), pickupName, offlineId });
        await done();
      }}
    >
      <Field label={tr("Quantité ({1})", offer.unitLabel)} type="number" min={1} max={1000} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      <Field label={tr("Nom de la personne qui retire")} required maxLength={150} value={pickupName} onChange={(e) => setPickupName(e.target.value)} />
      <p>{tr("Le prix final est celui du palier atteint à la fin. Tu ne paies rien maintenant.")}</p>
    </Form>
  );
}

/** « J'ai payé » : une déclaration, que la boutique doit encore confirmer. */
function DeclarePayment({ order, done }: { order: Order; done: () => Promise<void> }) {
  const [method, setMethod] = useState("cash");
  const [tx, setTx] = useState("");
  const pay = async (m: string, id?: string) => {
    await api(`/orders/${order.id}/payments`, { method: m, ...(id ? { txReference: id } : {}) });
    await done();
  };
  return (
    <>
      {order.amountDueMinor != null && <SmsPaste amountMinor={order.amountDueMinor} currency={order.currency} to={order.merchantName} onYes={(sms) => pay(sms.method ?? "other", sms.id)} />}
    <Form
      submit={tr("J'ai payé")}
      action={async () => {
        if (method !== "cash" && !tx.trim()) throw new Error(tr("Saisissez l'ID de la transaction."));
        await pay(method, method === "cash" ? undefined : tx.trim());
      }}
    >
      <Select label={tr("Moyen de paiement")} value={method} onChange={setMethod} options={Object.entries(METHODS)} />
      {method !== "cash" && <Field label={tr("ID de la transaction")} value={tx} onChange={(e) => setTx(e.target.value)} />}
      <small>{tr("La boutique vérifie, puis confirme. Mchango ne touche pas l'argent.")}</small>
    </Form>
    </>
  );
}

export function MyOrder({ order: x, changed }: { order: Order; changed: () => Promise<void> }) {
  const [quantity, setQuantity] = useState(String(x.quantity));
  const changeable = x.status === "reserved" && isOpen({ status: x.offerStatus, endsAt: x.endsAt });
  const due = x.amountDueMinor ?? x.indicativeTotalMinor;
  return (
    <div className="card">
      <b>
        {x.quantity} × {x.unitLabel}
      </b>{" "}
      <span className="pill">{ORDER_STATUS[x.status] ?? x.status}</span>
      {due !== null && (
        <small>
          {x.status === "paid" || x.status === "picked_up" ? tr("Payé") : x.amountDueMinor !== null ? tr("À payer") : tr("Total si le prix ne change pas")} : {amount(Number(due), x.currency)}
        </small>
      )}
      <small>{tr("Retrait au nom de {1}", x.pickupName)}</small>
      {x.pickupCode && (
        <>
          <p className="code">{x.pickupCode}</p>
          <small>
            {tr("Code à montrer à la boutique{1}", x.pickupDeadline && tr(", avant le {1}", dateTime(x.pickupDeadline)))}
          </small>
        </>
      )}
      {x.status === "ready" && (x.paymentStatus ? <p className="warning">{tr("Paiement déclaré : la boutique doit le confirmer.")}</p> : <DeclarePayment order={x} done={changed} />)}
      {changeable && (
        <Form
          submit={tr("Changer la quantité")}
          action={async () => {
            await api(`/orders/${x.id}`, { quantity: Number(quantity) }, "PATCH");
            await changed();
          }}
        >
          <Field label={tr("Quantité")} type="number" min={1} max={1000} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Form>
      )}
      {changeable && (
        <Action
          secondary
          label={tr("Annuler ma réservation")}
          run={async () => {
            if (!window.confirm(tr("Annuler cette réservation ?"))) return;
            await api(`/orders/${x.id}/cancel`, {});
            await changed();
          }}
        />
      )}
    </div>
  );
}

function Share({ offer }: { offer: Offer }) {
  const groups = useLoad<Group[]>("/groups");
  const [group, setGroup] = useState("");
  const [sent, setSent] = useState("");
  return (
    <>
      <h2>{tr("Inviter")}</h2>
      <Action
        secondary
        label={tr("Partager sur WhatsApp")}
        run={async () => {
          await api(`/offers/${offer.id}/shares`, { channel: "whatsapp" });
          const text = tr("{1} : {2} par {3} au lieu de {4}. Ouvre Mchango, « Achats groupés ».", offer.title, amount(price(offer), offer.currency), offer.unitLabel, amount(Number(offer.regularPriceMinor), offer.currency));
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
        }}
      />
      {groups.data && groups.data.length > 0 && (
        <>
          <Select label={tr("Proposer à un groupe")} value={group} onChange={(v) => (setGroup(v), setSent(""))} options={[["", tr("Choisir…")], ...groups.data.map((g) => [g.id, g.name] as [string, string])]} />
          {group && (
            <Action
              secondary
              label={tr("Proposer")}
              run={async () => {
                await api(`/offers/${offer.id}/shares`, { channel: "group", groupId: group });
                setSent(tr("Proposé au groupe."));
              }}
            />
          )}
          {sent && <p>{sent}</p>}
        </>
      )}
    </>
  );
}

function Discussion({ id }: { id: string }) {
  const { data, reload } = useLoad<{ id: string; authorName: string; fromMerchant: boolean; body: string; createdAt: string }[]>(`/offers/${id}/messages`);
  const [body, setBody] = useState("");
  return (
    <>
      <h2>{tr("Questions")}</h2>
      {data?.map((m) => (
        <div className="card" key={m.id}>
          <b>{m.authorName}</b> {m.fromMerchant && <span className="pill active">{tr("Boutique")}</span>}
          <p>{m.body}</p>
          <small>{dateTime(m.createdAt)}</small>
        </div>
      ))}
      <Form
        submit={tr("Envoyer")}
        action={async () => {
          await api(`/offers/${id}/messages`, { body: body.trim() });
          setBody("");
          await reload();
        }}
      >
        <Field label={tr("Votre question")} required maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} />
      </Form>
    </>
  );
}

export function Orders({ go }: { go: (to: string) => void }) {
  const { data, error, reload } = useLoad<Order[]>("/me/orders");
  if (!data) return <Status error={error} reload={reload} />;
  return (
    <>
      <h1>{tr("Mes commandes")}</h1>
      {data.length === 0 && <p>{tr("Aucune commande.")}</p>}
      {data.map((x) => (
        <section key={x.id}>
          <button className="link" onClick={() => go(`o/${x.offerId}`)}>
            {x.title} · {x.merchantName}
          </button>
          <MyOrder order={x} changed={reload} />
        </section>
      ))}
    </>
  );
}

export function Proposals({ groupId }: { groupId: string }) {
  const { data } = useLoad<Proposal[]>(`/groups/${groupId}/proposals`);
  if (!data?.length) return null;
  return (
    <>
      <h2>{tr("Achats proposés")}</h2>
      {data.map((p) => (
        <a className="card open" key={p.offerId} href={`#o/${p.offerId}`}>
          <h3>{p.title}</h3>
          <small>
            {tr("Proposé par {1} · {2} membre(s) ont réservé · {3}", p.proposedByName, p.confirmedMembers, OFFER_STATUS[p.status] ?? p.status)}
          </small>
        </a>
      ))}
    </>
  );
}
