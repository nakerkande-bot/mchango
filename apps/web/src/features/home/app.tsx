"use client";

import { language, setLanguage, subscribe, tr } from "@/lib/i18n";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { setToken } from "@/lib/api";
import { cancelPinReset, checkPinReset, type Device, forget, type Guarantor, loadDevice, loadReset, unlock, watchSession } from "@/lib/auth";
import { useBiometric } from "@/features/auth/biometric";
import { Home } from "./home";
import { SignIn } from "@/features/auth/sign-in";
import { Avatar, Brand, Form, PinField } from "@/components/ui";
import { Action } from "@/components/ui-extra";

type State =
  | { view: "loading" | "signedOut" | "recovery" }
  | { view: "locked" | "signedIn"; device: Device };

/** L'app redemande le PIN après 2 minutes en arrière-plan. */
const BACKGROUND_LOCK_MS = 2 * 60_000;

export function App() {
  useSyncExternalStore(subscribe, language, () => "fr" as const);
  const [state, setState] = useState<State>({ view: "loading" });
  const [pin, setPin] = useState("");
  const [guarantors, setGuarantors] = useState<Guarantor[]>([]);

  const load = useCallback(async () => {
    const device = await loadDevice();
    if (device) setState({ view: "locked", device });
    else setState({ view: (await loadReset()) ? "recovery" : "signedOut" });
  }, []);

  const lock = useCallback(() => {
    setToken(null);
    setPin("");
    setState((s) => (s.view === "signedIn" ? { view: "locked", device: s.device } : s));
  }, []);

  useEffect(() => {
    setLanguage(localStorage.getItem("language"));
    watchSession(() => setState({ view: "signedOut" }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture d'IndexedDB au démarrage
    void load();
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > BACKGROUND_LOCK_MS) lock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [load, lock]);

  const signedIn = (device: Device) => {
    setPin("");
    setState({ view: "signedIn", device });
  };
  const signOut = async () => {
    await forget();
    setState({ view: "signedOut" });
  };

  switch (state.view) {
    case "loading":
      return <p className="loading">{tr("Chargement…")}</p>;
    case "signedOut":
      return <SignIn done={signedIn} pending={() => setState({ view: "recovery" })} />;
    case "signedIn":
      return <Home key={language()} name={state.device.fullName} userId={state.device.userId} lock={lock} signOut={signOut} />;
    case "locked":
      return (
        <div className="center">
          <header>
            <Brand />
          </header>
          <div className="unlock">
            <Avatar name={state.device.fullName} size="big" />
          </div>
          <Form submit={tr("Ouvrir")} action={async () => signedIn(await unlock(pin))}>
            <h1>{state.device.fullName}</h1>
            <PinField label={tr("Votre PIN")} value={pin} onChange={setPin} autoFocus />
          </Form>
          <OpenWithBiometric done={signedIn} />
          <button className="link" onClick={signOut}>
            {tr("PIN oublié ou autre compte")}
          </button>
        </div>
      );
    case "recovery":
      return (
        <>
          <header>
            <Brand />
          </header>
          <Form
            submit={tr("Vérifier")}
            action={async () => {
              const reset = await loadReset();
              if (!reset) return load();
              const res = await checkPinReset(reset);
              if (res.device) return signedIn(res.device);
              if (res.status !== "pending") return load();
              setGuarantors(res.guarantors);
            }}
          >
            <h1>{tr("En attente d'un garant")}</h1>
            <p>{tr("Parlez à une personne de votre tontine : elle doit confirmer votre demande dans l'app.")}</p>
            <ul>
              {guarantors.map((g) => (
                <li key={g.fullName + g.groupName}>
                  {g.fullName} ({g.groupName})
                </li>
              ))}
            </ul>
          </Form>
          <button
            className="link"
            onClick={async () => {
              await cancelPinReset();
              await load();
            }}
          >
            {tr("Abandonner la demande")}
          </button>
        </>
      );
  }
}

function OpenWithBiometric({ done }: { done: (d: Device) => void }) {
  const { enabled } = useBiometric();
  return enabled ? <Action secondary label={tr("Utiliser mon empreinte")} run={async () => done(await unlock())} /> : null;
}
