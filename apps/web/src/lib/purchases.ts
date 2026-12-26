import { labels } from "./i18n";
// Achats groupés (spec/achats.md). Montants en unités mineures.
export interface Offer {
  id: string;
  title: string;
  description: string | null;
  unitLabel: string;
  currency: string;
  regularPriceMinor: number;
  endsAt: string;
  status: string;
  finalUnitPriceMinor: number | null;
  merchantName: string;
  merchantAddress: string;
  city: string;
  commune: string;
  confirmedUnits: number;
  thresholdUnits: number;
  reachedUnitPriceMinor: number | null;
  tiers: { minQuantity: number; unitPriceMinor: number }[];
  photos?: string[];
}

export interface Order {
  id: string;
  offerId: string;
  quantity: number;
  pickupName: string;
  status: string;
  title: string;
  unitLabel: string;
  currency: string;
  offerStatus: string;
  endsAt: string;
  amountDueMinor: number | null;
  indicativeTotalMinor: number | null;
  pickupDeadline: string | null;
  merchantName: string;
  merchantAddress: string;
  pickupCode: string | null;
  /** null : rien de déclaré ; declared : la boutique doit confirmer ; confirmed */
  paymentStatus: string | null;
}

export const OFFER_STATUS = labels({ draft: "Brouillon", open: "Ouverte", closed: "Clôturée", fulfilled: "Terminée", cancelled: "Annulée" });
export const ORDER_STATUS = labels({ reserved: "Réservée", ready: "À payer en boutique", paid: "Payée, à retirer", picked_up: "Retirée", cancelled: "Annulée", expired: "Expirée" });

export const price = (o: Offer) => Number(o.finalUnitPriceMinor ?? o.reachedUnitPriceMinor ?? o.tiers[0]?.unitPriceMinor ?? o.regularPriceMinor);
export const isOpen = (o: { status: string; endsAt: string }) => o.status === "open" && new Date(o.endsAt).getTime() > Date.now();
