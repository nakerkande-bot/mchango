import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSms } from "../src/lib/sms.ts";

// Formats réels, noms et numéros remplacés (comme apps/mobile/test/operator_sms_test.dart).
test("SMS mobile money : ID, sens et montant de l'opération, jamais le solde", () => {
  const read = (t: string) => {
    const s = parseSms(t);
    return s && [s.id, s.kind, s.method, s.amountMinor, s.currency];
  };
  assert.deepEqual(read("Trans ID: XX261024.0912.P10293: Vous avez envoye USD 20.0000 a 990000001. Nouveau solde est: 3.10 USD."), ["XX261024.0912.P10293", "sent", "airtel", 2000, "USD"]);
  assert.deepEqual(read("Vous avez envoye 20 000 CDF a MAMA EXEMPLE. ID: AB12CD34EF. Solde: 45 500 CDF"), ["AB12CD34EF", "sent", null, 20000, "CDF"]);
  assert.deepEqual(read("Le depot effectue par 1234567 - MEMBRE EXEMPLE a reussi Montant:20,00 USD Solde disponible:34,51 USD Reference de la transaction:DH2769HLCYN le 02-08-2026"), ["DH2769HLCYN", "received", null, 2000, "USD"]);
  assert.equal(parseSms("TID:CO261019.1034.T00551. Vous avez retire 5.0000 USD")?.kind, "withdrawal");
  assert.equal(parseSms("Bonjour, rendez-vous demain au marché"), null);
});
