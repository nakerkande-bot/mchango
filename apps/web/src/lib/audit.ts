// Vérification du journal chaîné (spec/audit-hash.md), comme packages/mchango_audit.

/** Événement tel que renvoyé par l'API. `created_at` et `payload` sont hachés tels quels. */
export interface AuditEvent {
  chain_id: string;
  seq: number;
  prev_hash: string;
  actor_type: string;
  actor_id: string | null;
  device_id: string | null;
  action: string;
  created_at: string;
  payload: string;
  signature: string | null;
  hash: string;
  actor_name?: string | null;
}

export interface ChainHead {
  seq: number;
  hash: string;
}

export const GENESIS: ChainHead = { seq: 0, hash: "0".repeat(64) };

export async function computeHash(e: AuditEvent): Promise<string> {
  const text = [
    "mchango-v1", e.chain_id, String(e.seq), e.prev_hash, e.actor_type, e.actor_id ?? "", e.device_id ?? "",
    e.action, e.created_at, e.payload, e.signature ?? "",
  ].join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyChain(chainId: string, events: AuditEvent[], from: ChainHead = GENESIS) {
  let head = from;
  for (const e of events) {
    const broken =
      e.chain_id !== chainId || e.seq !== head.seq + 1 || e.prev_hash !== head.hash || (await computeHash(e)) !== e.hash;
    if (broken) return { head, firstInvalidSeq: head.seq + 1 };
    head = { seq: e.seq, hash: e.hash };
  }
  return { head, firstInvalidSeq: null };
}

/** Le dernier point déjà vérifié a disparu ou changé : l'historique a été réécrit. */
export const isRewritten = (known: ChainHead | undefined, events: AuditEvent[]) =>
  !!known && events.find((e) => e.seq === known.seq)?.hash !== known.hash;
