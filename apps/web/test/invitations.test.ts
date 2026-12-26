import assert from "node:assert/strict";
import { test } from "node:test";
import { pickInvitations } from "../src/lib/invitations.ts";

const p = (offerId: string, endsAt: string, status = "open", proposedByMe = false) => ({ offerId, title: offerId, status, endsAt, proposedByName: "Neema", proposedByMe, confirmedMembers: 0 });

test("l'accueil montre les achats ouverts, non réservés ni proposés par moi, une seule fois, les plus urgents d'abord, 3 au plus", () => {
  const groups = [
    { name: "A", proposals: [p("tard", "2027-01-09"), p("fini", "2027-01-01", "closed"), p("pris", "2027-01-01"), p("le mien", "2027-01-01", "open", true), p("double", "2027-01-05")] },
    { name: "B", proposals: [p("double", "2027-01-05"), p("annulé", "2027-01-02"), p("milieu", "2027-01-07")] },
  ];
  const orders = [{ offerId: "pris", status: "reserved" }, { offerId: "annulé", status: "cancelled" }];
  const result = pickInvitations(groups, orders);
  assert.deepEqual(result.map((r) => [r.offerId, r.groupName]), [["annulé", "B"], ["double", "A"], ["milieu", "B"]]);
});
