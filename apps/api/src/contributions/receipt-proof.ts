import type { Queryable } from '../infra/database.js';

/**
 * Numéro lisible, événement du journal qui a confirmé le paiement (seq + hash) et contenu du QR code
 * (format documenté dans spec/receipts.md).
 */
export async function receiptProof(
  q: Queryable,
  source: { table: 'contributions' | 'remittances'; id: string; groupId: string; number: string },
) {
  // Chaîne du groupe, ou chaîne privée de la cotisation (Travailleurs, db/024)
  const { rows } = await q.query<{ chain_id: string; seq: string; hash: string }>(
    `SELECT chain_id, seq, hash FROM audit_log
     WHERE chain_id IN ($1, coalesce(audit_slot_chain($3::uuid), $1)) AND action = $4
       AND payload::jsonb ->> 'id' = $2 AND payload::jsonb ->> 'status' = 'confirmed'
     ORDER BY seq LIMIT 1`,
    [`group:${source.groupId}`, source.id, source.id, `${source.table}.update`],
  );
  const receiptNumber = `MCH-${source.number.padStart(8, '0')}`;
  const audit = { chainId: rows[0].chain_id, seq: Number(rows[0].seq), hash: rows[0].hash };
  return {
    receiptNumber,
    audit,
    qrPayload: `MCHANGO1|${receiptNumber}|${source.id}|${source.groupId}|${audit.seq}|${audit.hash}`,
  };
}
