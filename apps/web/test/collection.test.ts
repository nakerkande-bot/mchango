import assert from "node:assert/strict";
import { test } from "node:test";
import { accountPaid, canReport, emptyNumber, normalizePhone, numberProblem, payoutBody, remittanceStatus } from "../src/lib/collection.ts";

const airtel = { operator: "airtel", phone: "0990000011", holderName: "Furaha Mbuyi" };
const mpesa = { operator: "mpesa", phone: "081 000 00 12", holderName: "Furaha M." };

test("numéro : mêmes écritures acceptées que le serveur", () => {
  for (const ok of ["0990000011", "990000011", "243990000011", "00243990000011", "+243 99 000 0011"]) assert.equal(normalizePhone(ok), "+243990000011", ok);
  for (const bad of ["", "099", "0190000011", "+33612345678", "09900000111"]) assert.equal(normalizePhone(bad), null, bad);
});

test("un numéro suffit, deux sur deux opérateurs différents", () => {
  assert.equal(numberProblem([airtel]), null);
  assert.equal(numberProblem([airtel, mpesa]), null);
  assert.equal(numberProblem([{ ...airtel, phone: "099" }]), "phone");
  assert.equal(numberProblem([{ ...airtel, holderName: " " }]), "holder");
  assert.equal(numberProblem([airtel, { ...mpesa, operator: "airtel" }]), "sameOperator");
  assert.equal(numberProblem([airtel, { ...mpesa, phone: "+243990000011" }]), "samePhone");
});

test("le deuxième numéro propose un autre opérateur que le premier", () => {
  assert.equal(emptyNumber([mpesa]).operator, "airtel");
  assert.equal(emptyNumber([airtel]).operator, "mpesa");
});

test("les numéros partent seulement si le président collecte", () => {
  assert.deepEqual(payoutBody("direct_to_beneficiary", [airtel]), { payoutMode: "direct_to_beneficiary" });
  assert.deepEqual(payoutBody("president", [{ ...mpesa, holderName: " Furaha M. " }]), {
    payoutMode: "president",
    collectionAccounts: [{ operator: "mpesa", phone: "+243810000012", holderName: "Furaha M." }],
  });
});

const numbers = [{ id: "a", operator: "mpesa" }, { id: "b", operator: "airtel" }];

test("SMS collé : on retrouve le numéro du président payé, ou on le demande", () => {
  assert.equal(accountPaid(numbers, "", "airtel")?.id, "b");
  assert.equal(accountPaid(numbers, "a", "airtel")?.id, "a", "le choix de la personne passe avant");
  assert.equal(accountPaid(numbers, "", null), undefined);
  assert.equal(accountPaid(numbers, "", "orange"), undefined);
  assert.equal(accountPaid([numbers[0]], "", null)?.id, "a", "un seul numéro : pas de question");
  assert.equal(accountPaid([], "", "mpesa"), undefined);
});

test("signaler un paiement sans réponse : après 48 heures seulement", () => {
  const declared = "2027-01-01T10:00:00.000Z";
  assert.equal(canReport(declared, Date.parse("2027-01-03T09:59:00.000Z")), false);
  assert.equal(canReport(declared, Date.parse("2027-01-03T10:00:00.000Z")), true);
});

test("remise : ce que le président a déclaré passe avant le retard", () => {
  const r = { ready: false, late: false, payment: null };
  assert.equal(remittanceStatus(r), "waiting");
  assert.equal(remittanceStatus({ ...r, ready: true }), "ready");
  assert.equal(remittanceStatus({ ...r, ready: true, late: true }), "late");
  assert.equal(remittanceStatus({ ...r, ready: true, payment: { status: "disputed" } }), "disputed");
});
