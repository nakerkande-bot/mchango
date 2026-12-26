"use client";

import { tr } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { type AuditEvent, type ChainHead, isRewritten, verifyChain } from "@/lib/audit";
import { describe } from "@/lib/events";
import { dateTime } from "@/lib/format";
import { read, write } from "@/lib/store";
import type { Group } from "@/lib/types";
import { Status, useLoad } from "@/components/ui-extra";

interface Checked {
  chainId: string;
  title: string;
  events: AuditEvent[];
  problem: string | null;
}

/** Vérifie la chaîne, la compare au dernier point mémorisé ici, puis mémorise la nouvelle tête. */
async function check(chainId: string, title: string, events: AuditEvent[]): Promise<Checked> {
  const key = `head:${chainId}`;
  const known = await read<ChainHead>(key);
  const { head, firstInvalidSeq } = await verifyChain(chainId, events);
  const rewritten = isRewritten(known, events);
  if (firstInvalidSeq === null && !rewritten && events.length) await write(key, head);
  const problem = rewritten
    ? tr("L'historique a changé depuis votre dernière vérification.")
    : firstInvalidSeq !== null
      ? tr("Le journal est incohérent à partir de l'événement n° {1}.", firstInvalidSeq)
      : null;
  return { chainId, title, events, problem };
}

async function load(groupId: string) {
  const events: AuditEvent[] = [];
  for (;;) {
    const page = await api<{ events: AuditEvent[] }>(`/groups/${groupId}/history?afterSeq=${events.at(-1)?.seq ?? 0}`);
    events.push(...page.events);
    if (page.events.length < 500) break;
  }
  const { chains } = await api<{ chains: { chainId: string; cycleNumber: number; payer: { fullName: string }; events: AuditEvent[] }[] }>(
    `/groups/${groupId}/private-history`,
  );
  return [
    await check(`group:${groupId}`, tr("Journal de la tontine"), events),
    ...(await Promise.all(chains.map((c) => check(c.chainId, tr("Paiement confidentiel · tour {1} · {2}", c.cycleNumber, c.payer.fullName), c.events)))),
  ];
}

export function HistoryScreen({ groupId }: { groupId: string }) {
  const { data: group } = useLoad<Group>(`/groups/${groupId}`);
  const [chains, setChains] = useState<Checked[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    () =>
      load(groupId).then(
        (result) => {
          setChains(result);
          setError(null);
        },
        (e: Error) => setError(e.message),
      ),
    [groupId],
  );
  useEffect(() => {
    void run();
  }, [run]);
  if (!chains || !group) return <Status error={error} reload={run} />;

  const broken = chains.filter((c) => c.problem);
  return (
    <>
      <h1>{tr("Historique")}</h1>
      <div className={broken.length ? "warning danger" : "warning ok"}>
        <b>{broken.length ? tr("Problème détecté") : tr("Intact")}</b>
        <p>
          {broken.length
            ? tr("{1} Prévenez le groupe et Mchango.", broken[0].problem)
            : tr("Journal vérifié dans ce navigateur : {1} événements, aucun n'a été modifié ni supprimé.", chains.reduce((n, c) => n + c.events.length, 0))}
        </p>
      </div>
      {chains.map((c) => (
        <section key={c.chainId}>
          <h2>{c.title}</h2>
          {c.problem && <p className="error">{c.problem}</p>}
          {[...c.events].reverse().map((e) => (
            <div className="row" key={e.seq}>
              <span>
                {describe(e.action, e.payload, e.actor_name ?? "Mchango", group.currency)}
                <small>
                  n° {e.seq} · {dateTime(e.created_at)} · {e.hash.slice(0, 12)}…
                </small>
              </span>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
