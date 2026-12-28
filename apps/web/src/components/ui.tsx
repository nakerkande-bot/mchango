"use client";

import { api } from "@/lib/api";
import { language, LANGUAGES, setLanguage, tr } from "@/lib/i18n";
import { type FormEvent, type InputHTMLAttributes, type ReactNode, useState } from "react";
import { usePhoto } from "@/lib/photos";

/** Prénom, avec le titre s'il y en a un : « Maman Neema », pas « Maman » (comme l'app mobile). */
export function firstName(fullName: string) {
  const words = fullName.trim().split(/\s+/);
  const titles = ["maman", "mama", "mam", "papa", "mme", "mr", "mère", "sœur", "frère", "pasteur", "abbé"];
  return words.length > 1 && titles.includes(words[0].toLowerCase()) ? `${words[0]} ${words[1]}` : words[0];
}

/** Le rond d'un membre : sa photo, ou ses initiales tant qu'elle manque. */
export function Avatar({ name, photo, letters = 2, size = "" }: { name: string; photo?: string | null; letters?: number; size?: "" | "big" | "huge" }) {
  const url = usePhoto(photo);
  const initials = name.trim().split(/\s+/).slice(0, letters).map((w) => [...w][0] ?? "");
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img className={`avatar ${size}`} src={url} alt="" />;
  return (
    <span className={`avatar ${size}`} aria-hidden="true">
      {initials.join("").toUpperCase()}
    </span>
  );
}

export function Brand() {
  return (
    <div className="brand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" width={36} height={36} /> Mchango
    </div>
  );
}

/** Choix de la langue ; `saved` l'enregistre aussi sur le serveur, pour les SMS. */
export function Languages({ saved }: { saved?: boolean }) {
  return (
    <div className="languages">
      {LANGUAGES.map(([code, label]) => (
        <button
          key={code}
          type="button"
          className="link"
          lang={code}
          aria-pressed={language() === code}
          onClick={() => {
            setLanguage(code);
            if (saved) void api("/me/language", { language: code }, "PUT").catch(() => {});
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}

export function PinField(props: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <Field
      label={props.label}
      className="pin"
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={6}
      autoFocus={props.autoFocus}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value.replace(/\D/g, ""))}
    />
  );
}

/** `dock` : le bouton reste en bas de l'écran, sous le pouce. `note` : une phrase courte sous ce bouton. */
type FormProps = { submit: string; action: () => Promise<unknown>; children: ReactNode; dock?: boolean; note?: string; disabled?: boolean };

/** Formulaire à un bouton : bloque les doubles envois et affiche l'erreur. */
export function Form({ submit, action, children, dock, note, disabled }: FormProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Une erreur est survenue."));
    } finally {
      setBusy(false);
    }
  }
  return (
    // Nos messages sont traduits, pas ceux du navigateur
    <form onSubmit={send} className={dock ? "screen" : undefined} noValidate={dock}>
      {/* On corrige la réponse : le message d'erreur a fini son travail */}
      {dock ? (
        <div className="body" onClick={() => setError(null)} onChange={() => setError(null)}>
          {children}
        </div>
      ) : (
        children
      )}
      <div className={dock ? "dock" : undefined}>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || disabled}>
          {busy ? tr("Patientez…") : submit}
        </button>
        {note && <small>{note}</small>}
      </div>
    </form>
  );
}
