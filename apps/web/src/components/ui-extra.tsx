"use client";

import { tr } from "@/lib/i18n";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

/** Charge une ressource de l'API, avec rechargement. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(
    () =>
      api<T>(path).then(
        (value) => {
          setData(value);
          setError(null);
        },
        (e: Error) => setError(e.message),
      ),
    [path],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}

export function Status({ error, reload }: { error: string | null; reload: () => unknown }) {
  if (!error) return <p className="loading">{tr("Chargement…")}</p>;
  return (
    <p className="error" role="alert">
      {error}{" "}
      <button className="link" onClick={() => reload()}>
        {tr("Réessayer")}
      </button>
    </p>
  );
}

/** Bouton d'action : bloque le double envoi et affiche l'erreur du serveur. */
export function Action({ label, name, run, secondary, danger }: { label: ReactNode; /** Nom lu à voix haute, si le bouton n'a qu'une icône */ name?: string; run: () => Promise<unknown>; secondary?: boolean; /** Action définitive, en rouge */ danger?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        aria-label={name}
        className={danger ? "secondary danger" : secondary ? "secondary" : "primary"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await run();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy && !name ? tr("Patientez…") : label}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
