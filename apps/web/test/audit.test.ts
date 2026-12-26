import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type AuditEvent, isRewritten, verifyChain } from "../src/lib/audit.ts";

const vectors = JSON.parse(readFileSync(new URL("../../../spec/test-vectors/audit_chain.json", import.meta.url), "utf8"));
const chains: { chain_id: string; events: AuditEvent[] }[] = vectors.chains;

test("les vecteurs communs sont intacts", async () => {
  for (const c of chains) {
    assert.equal((await verifyChain(c.chain_id, c.events)).firstInvalidSeq, null, c.chain_id);
  }
});

test("un contenu modifié, un trou ou une autre chaîne sont détectés", async () => {
  const c = chains.find((x) => x.events.length > 2)!;
  const changed = c.events.map((e, i) => (i === 1 ? { ...e, payload: e.payload + " " } : e));
  assert.equal((await verifyChain(c.chain_id, changed)).firstInvalidSeq, 2);
  assert.equal((await verifyChain(c.chain_id, c.events.filter((_, i) => i !== 1))).firstInvalidSeq, 2);
  assert.equal((await verifyChain("group:autre", c.events)).firstInvalidSeq, 1);
});

test("un historique réécrit ou raccourci est détecté", () => {
  const { events } = chains.find((x) => x.events.length > 2)!;
  const last = events[events.length - 1];
  assert.equal(isRewritten(undefined, events), false);
  assert.equal(isRewritten(last, events), false);
  assert.equal(isRewritten({ seq: last.seq, hash: "0".repeat(64) }, events), true);
  assert.equal(isRewritten(last, events.slice(0, -1)), true);
});
