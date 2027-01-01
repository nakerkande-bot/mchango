"use client";

import { tr } from "@/lib/i18n";
import { useState } from "react";
import { api } from "@/lib/api";
import { emptyNumber, numberProblem, payoutBody } from "@/lib/collection";
import { amount, FREQUENCY, parseAmount, shortDay, today } from "@/lib/format";
import type { Group } from "@/lib/types";
import { TopBar } from "@/components/bars";
import { Choices } from "@/components/choices";
import { Icon } from "@/components/icons";
import { Field, Form } from "@/components/ui";
import { FeeSelect, Payday } from "./fields";
import { checkPayout, PayoutFields } from "./payout";

const STEPS = 5;
const QUICK: Record<string, number[]> = { CDF: [5000, 10000, 20000, 50000], USD: [500, 1000, 2000, 5000] };

/**
 * Créer une tontine : cinq questions, une par écran. `asked` : la question demandée par l'adresse
 * (#new, #new/2…) : le bouton « retour » du téléphone revient à la question d'avant, sans rien perdre.
 */
export function CreateGroup({ asked, back, go }: { asked: number; back: () => void; go: (to: string) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("community");
  const [currency, setCurrency] = useState("CDF");
  const [value, setValue] = useState("");
  const [frequency, setFrequency] = useState("weekly");
  const [startDate, setStartDate] = useState(() => today());
  const [max, setMax] = useState("10");
  const [fee, setFee] = useState("0");
  const [mode, setMode] = useState("direct_to_beneficiary");
  const [numbers, setNumbers] = useState(() => [emptyNumber()]);
  const [payday, setPayday] = useState("");
  const [shift, setShift] = useState("before");
  const paydayAllowed = category === "workers" && frequency === "monthly";
  const usd = currency === "USD";
  const minor = parseAmount(value, currency);
  const members = Number(max);
  const membersOk = Number.isInteger(members) && members >= 2 && members <= 100;
  const named = name.trim().length >= 2;
  // Page rechargée au milieu : on reprend à la première question sans réponse
  const step = Math.min(asked, !named ? 1 : !minor ? 2 : !membersOk ? 3 : mode === "president" && numberProblem(numbers) ? 4 : STEPS);
  const pot = minor && membersOk ? minor * (members - 1) : null;

  async function next() {
    if (step === 1 && !named) throw new Error(tr("Donnez un nom à la tontine."));
    if (step === 2 && !minor) throw new Error(tr("Entrez un montant en chiffres, par exemple {1}.", usd ? "20" : "20000"));
    if (step === 3 && !membersOk) throw new Error(tr("Entre 2 et 100 membres."));
    if (step === 3 && !(startDate >= today())) throw new Error(tr("Choisissez une date à partir d'aujourd'hui."));
    if (step === 4) checkPayout(mode, numbers);
    if (step < STEPS) return go(`new/${step + 1}`);
    const group = await api<Group>("/groups", {
      name: name.trim(),
      category,
      currency,
      contributionAmountMinor: minor,
      frequency,
      startDate,
      maxMembers: members,
      presidentFeeBps: Number(fee),
      ...payoutBody(mode, numbers),
      ...(paydayAllowed && payday ? { payday: Number(payday), paydayShift: shift } : {}),
    });
    // « Retour » ne revient pas dans le formulaire d'une tontine déjà créée
    window.location.replace(`#g/${group.id}`);
  }

  return (
    <>
      <TopBar title={tr("Nouvelle tontine")} back={back}>
        <small>{tr("{1} sur {2}", step, STEPS)}</small>
      </TopBar>
      <div className="steps" aria-hidden="true">
        {Array.from({ length: STEPS }, (_, i) => (
          <i key={i} className={i < step ? "on" : ""} />
        ))}
      </div>
      <Form key={step} dock submit={step < STEPS ? tr("Continuer") : tr("Créer la tontine")} action={next}>
        {step === 1 && (
          <>
            <h1>{tr("Quelle tontine créez-vous ?")}</h1>
            <Field label={tr("Nom de la tontine")} placeholder={tr("Ex. : Kwetu – achat véhicule")} value={name} onChange={(e) => setName(e.target.value)} />
            <Choices
              title={tr("Le type de groupe")}
              value={category}
              onChange={setCategory}
              options={[
                { value: "community", icon: "groups", label: tr("Communautaire"), detail: tr("Voisins, amis, marchands, taxi-motos, associations de quartier.") },
                { value: "organization", icon: "buildings", label: tr("Organisation"), detail: tr("Associations, coopératives, syndicats, ONG, mutuelles.") },
                { value: "workers", icon: "briefcase", label: tr("Travailleurs"), detail: tr("Collègues d'un même employeur ou d'un même métier, fonctionnaires.") },
                { value: "religion", icon: "faith", label: tr("Religion"), detail: tr("Églises, paroisses, mosquées, communautés et leurs groupes.") },
              ]}
            />
          </>
        )}
        {step === 2 && (
          <>
            <h1>{tr("Combien paie chaque membre ?")}</h1>
            <div className="money">
              <Field label={tr("À chaque tour")} inputMode="decimal" placeholder={usd ? "20" : "20 000"} value={value} onChange={(e) => setValue(e.target.value)} />
              <Choices
                row
                title={tr("Devise")}
                value={currency}
                onChange={(c) => {
                  setCurrency(c);
                  setValue("");
                }}
                options={[
                  { value: "CDF", label: "FC" },
                  { value: "USD", label: "$" },
                ]}
              />
            </div>
            <div className="chips">
              {QUICK[currency].map((q) => {
                const text = usd ? String(q / 100) : q.toLocaleString("fr-FR").replace(/\s/g, " ");
                return (
                  <button type="button" key={q} aria-pressed={minor === q} onClick={() => setValue(text)}>
                    {usd ? `${text} $` : text}
                  </button>
                );
              })}
            </div>
            <Choices
              row
              title={tr("Tous les combien ?")}
              value={frequency}
              onChange={setFrequency}
              options={[
                { value: "daily", label: tr("Jour") },
                { value: "weekly", label: tr("Semaine") },
                { value: "monthly", label: tr("Mois") },
              ]}
            />
            {paydayAllowed && <Payday day={payday} setDay={setPayday} shift={shift} setShift={setShift} />}
          </>
        )}
        {step === 3 && (
          <>
            <h1>{tr("Combien de personnes ?")}</h1>
            <Field label={tr("Nombre de membres")} inputMode="numeric" maxLength={3} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} />
            {pot && (
              <div className="warning ok line">
                <Icon name="receive" size={32} />
                <span>{tr("Avec {1} membres, chaque bénéficiaire recevra {2} à son tour (les cotisations des autres membres).", members, amount(pot, currency))}</span>
              </div>
            )}
            <Field label={tr("Quand commence le premier tour ?")} type="date" min={today()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </>
        )}
        {step === 4 && (
          <>
            <h1>{tr("À qui va l'argent ?")}</h1>
            <PayoutFields mode={mode} setMode={setMode} numbers={numbers} setNumbers={setNumbers} />
          </>
        )}
        {step === STEPS && (
          <>
            <h1>{tr("Le président reçoit-il une part ?")}</h1>
            <FeeSelect value={fee} onChange={setFee} />
            {/* Tout relire avant de créer */}
            <dl>
              <div>
                <dt>{FREQUENCY[frequency]}</dt>
                <dd>{amount(minor ?? 0, currency)}</dd>
              </div>
              <div>
                <dt>{tr("Membres")}</dt>
                <dd>{max}</dd>
              </div>
              <div>
                <dt>{tr("Premier tour")}</dt>
                <dd>{shortDay(startDate)}</dd>
              </div>
            </dl>
            <small>
              {mode === "president"
                ? tr("Chaque membre paie sur votre numéro, puis vous remettez la somme à la personne dont c'est le tour. Mchango ne détient jamais votre argent.")
                : tr("Chaque membre paie directement le bénéficiaire du tour. Mchango ne détient jamais votre argent.")}
            </small>
          </>
        )}
      </Form>
    </>
  );
}
