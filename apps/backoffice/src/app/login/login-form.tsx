"use client";

import { useActionState, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { login } from "../actions";

const EMAIL_KEY = "mchango_staff_email";

/** Icônes du formulaire (traits simples, couleur du texte). */
const icons = {
  mail: "M4 6h16v12H4V6Zm0 1 8 6 8-6",
  lock: "M6 11h12v9H6v-9Zm2 0V8a4 4 0 0 1 8 0v3",
  shield: "M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.500 7-10V6l-7-3Zm-3 9 2.500 2.500L15.500 10",
  eye: "M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Zm10 2.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  eyeOff: "M3 3l18 18M10.600 6.100A9.700 9.700 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3.200 3.900M6.600 7.600C3.800 9.300 2 12 2 12s3.500 6 10 6c1.600 0 3-.3 4.200-.9M9.900 9.900a2.500 2.500 0 0 0 3.500 3.500",
  alert: "M12 3 2 20h20L12 3Zm0 6v5m0 3v.5",
  arrow: "M5 12h14m-6-6 6 6-6 6",
} as const;

function Svg({ name, size = 18 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  );
}

function Field({ label, icon, children, trailing }: { label: string; icon: keyof typeof icons; children: ReactNode; trailing?: ReactNode }) {
  return (
    <label className="lf-field">
      <span className="lf-label">{label}</span>
      <span className="lf-control">
        <span className="lf-icon">
          <Svg name={icon} />
        </span>
        {children}
        {trailing}
      </span>
    </label>
  );
}

/** Code à 6 chiffres : six cases, avance toute seule, accepte un collage, écrit dans un seul champ `code`. */
function CodeBoxes({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, 6);
    onChange(clean);
    refs.current[Math.min(clean.length, 5)]?.focus();
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      onChange(value.slice(0, i - 1));
      refs.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    set(e.clipboardData.getData("text"));
  };

  return (
    <div className="lf-field" role="group" aria-labelledby="lf-code-label">
      <span className="lf-label" id="lf-code-label">
        Code à 6 chiffres
      </span>
      <div className={`lf-code ${invalid ? "invalid" : ""}`}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className={d ? "filled" : undefined}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={i === 0 ? 6 : 1}
            value={d}
            aria-label={`Chiffre ${i + 1} sur 6`}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "");
              if (typed.length > 1) return set(value.slice(0, i) + typed);
              const next = value.slice(0, i) + typed + value.slice(i + 1);
              onChange(next);
              if (typed && i < 5) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => onKey(i, e)}
            onPaste={onPaste}
            onFocus={(e) => e.target.select()}
          />
        ))}
      </div>
      <input type="hidden" name="code" value={value} />
    </div>
  );
}

export function LoginForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [code, setCode] = useState("");

  // Après un refus le code est périmé : on le vide et on repart de la première case
  const [state, action, pending] = useActionState(async (previous: Awaited<ReturnType<typeof login>>, form: FormData) => {
    const result = await login(previous, form);
    if (result?.error) {
      setCode("");
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>(".lf-code input")?.focus());
    }
    return result;
  }, null);

  // E-mail retenu sur cet ordinateur (jamais le mot de passe) ; le curseur va au premier champ vide
  useEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem(EMAIL_KEY) ?? "";
    } catch {
      /* stockage indisponible : on repart d'un champ vide */
    }
    if (saved && emailRef.current) emailRef.current.value = saved;
    (saved ? passwordRef : emailRef).current?.focus();
  }, []);

  // Code complet et e-mail + mot de passe remplis : on envoie sans attendre un clic
  useEffect(() => {
    const form = formRef.current;
    if (code.length === 6 && form && form.checkValidity()) form.requestSubmit();
  }, [code]);

  return (
    <form
      ref={formRef}
      action={action}
      className="lf"
      onSubmit={() => {
        try {
          localStorage.setItem(EMAIL_KEY, emailRef.current?.value.trim() ?? "");
        } catch {
          /* sans conséquence */
        }
      }}
    >
      <Field label="E-mail" icon="mail">
        <input
          name="email"
          type="email"
          autoComplete="username"
          placeholder="prenom@mchango.cd"
          ref={emailRef}
          required
        />
      </Field>

      <Field
        label="Mot de passe"
        icon="lock"
        trailing={
          <button
            type="button"
            className="lf-toggle"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-pressed={showPassword}
          >
            <Svg name={showPassword ? "eyeOff" : "eye"} />
          </button>
        }
      >
        <input
          name="password"
          ref={passwordRef}
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
          onBlur={() => setCapsLock(false)}
          required
        />
      </Field>
      {capsLock && (
        <p className="lf-hint warn" role="status">
          <Svg name="alert" size={15} /> Verrouillage des majuscules activé
        </p>
      )}

      <CodeBoxes value={code} onChange={setCode} invalid={!!state?.error && code === ""} />
      <p className="lf-hint">
        <Svg name="shield" size={15} /> Ouvrez votre application d&apos;authentification : le code change toutes les 30 secondes.
      </p>

      <button className="lf-submit" disabled={pending || code.length < 6}>
        {pending ? (
          <>
            <span className="lf-spinner" aria-hidden="true" /> Vérification…
          </>
        ) : (
          <>
            Se connecter <Svg name="arrow" size={18} />
          </>
        )}
      </button>

      <div aria-live="assertive">
        {state?.error && (
          <p className="lf-error" role="alert">
            <Svg name="alert" size={17} /> {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
