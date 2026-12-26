"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { type Device, linkBrowser, register, requestOtp, requestPinReset, verifyOtp } from "@/lib/auth";
import { pinWeakness } from "@/lib/crypto";
import { Icon } from "@/components/icons";
import { Brand, Field, Form, Languages, PinField } from "@/components/ui";

type Step = "phone" | "code" | "register" | "link" | "forgot";

/** Numéro → code SMS → (nom + PIN) ou (PIN du compte existant). */
export function SignIn({ done, pending }: { done: (d: Device) => void; pending: () => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [otpToken, setOtpToken] = useState("");

  function checkNewPin() {
    const weakness = pinWeakness(pin);
    if (weakness) throw new Error(weakness);
    if (pin !== pin2) throw new Error(tr("Les deux PIN ne sont pas identiques."));
  }

  return (
    <>
      <header>
        {step !== "phone" && (
          <button className="link back" onClick={() => setStep("phone")}>
            <Icon name="back" size={20} />
            {tr("Retour")}
          </button>
        )}
        <Brand />
      </header>

      {step === "phone" && <Languages />}
      {step === "phone" && (
        <Form
          key="phone"
          submit={tr("Recevoir un code par SMS")}
          action={async () => {
            await requestOtp(phone.trim());
            setCode("");
            setStep("code");
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="illustration" src="/ensemble.svg" alt={tr("Des membres cotisent ensemble")} />
          <h1>{tr("Bienvenue")}</h1>
          <p>{tr("Chaque cotisation, vérifiable. Entrez votre numéro de téléphone pour commencer.")}</p>
          <Field label={tr("Numéro de téléphone")} type="tel" placeholder="099 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Form>
      )}

      {step === "code" && (
        <Form
          key="code"
          submit={tr("Valider")}
          action={async () => {
            const result = await verifyOtp(phone.trim(), code);
            setOtpToken(result.otpToken);
            setPin("");
            setPin2("");
            setStep(result.accountExists ? "link" : "register");
          }}
        >
          <h1>{tr("Code reçu par SMS")}</h1>
          <p>{tr("Envoyé au {1}. Il expire dans 5 minutes.", phone)}</p>
          <Field label={tr("Code")} className="pin" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        </Form>
      )}

      {step === "register" && (
        <Form
          key="register"
          submit={tr("Créer mon compte")}
          action={async () => {
            if (name.trim().length < 2) throw new Error(tr("Entrez votre nom."));
            checkNewPin();
            done(await register(otpToken, name.trim(), pin));
          }}
        >
          <h1>{tr("Créer votre compte")}</h1>
          <Field label={tr("Votre nom, tel que les membres vous connaissent")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <PinField label={tr("Choisissez un PIN (6 chiffres)")} value={pin} onChange={setPin} />
          <PinField label={tr("Retapez le PIN")} value={pin2} onChange={setPin2} />
          <p>{tr("N'utilisez pas votre PIN mobile money.")}</p>
        </Form>
      )}

      {step === "link" && (
        <>
          <Form key="link" submit={tr("Continuer")} action={async () => done(await linkBrowser(otpToken, pin))}>
            <h1>{tr("Vous avez déjà un compte")}</h1>
            <p>{tr("Entrez votre PIN Mchango. Votre téléphone reste connecté ; un autre navigateur déjà connecté sera déconnecté.")}</p>
            <PinField label="PIN" value={pin} onChange={setPin} autoFocus />
          </Form>
          <button
            className="link"
            onClick={() => {
              setPin("");
              setStep("forgot");
            }}
          >
            {tr("PIN oublié ?")}
          </button>
        </>
      )}

      {step === "forgot" && (
        <Form
          key="forgot"
          submit={tr("Demander un nouveau PIN")}
          action={async () => {
            checkNewPin();
            const { device } = await requestPinReset(otpToken, pin);
            if (device) done(device);
            else pending();
          }}
        >
          <h1>{tr("Choisir un nouveau PIN")}</h1>
          <p>
            {tr("Si vous êtes dans une tontine, une personne du groupe devra confirmer que c'est bien vous. Tous vos appareils seront déconnectés.")}
          </p>
          <PinField label={tr("Nouveau PIN (6 chiffres)")} value={pin} onChange={setPin} autoFocus />
          <PinField label={tr("Retapez le nouveau PIN")} value={pin2} onChange={setPin2} />
        </Form>
      )}

      <footer>{tr("Mchango ne détient, ne transfère et ne garantit aucun fonds.")}</footer>
    </>
  );
}
