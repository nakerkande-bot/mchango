"use client";

import { tr } from "@/lib/i18n";
import { emptyNumber, type NumberDraft, numberProblem, OPERATORS } from "@/lib/collection";
import { METHODS } from "@/lib/format";
import { Choices } from "@/components/choices";
import { Field } from "@/components/ui";
import { Select } from "@/components/ui-extra";

type Props = { mode: string; setMode: (m: string) => void; numbers: NumberDraft[]; setNumbers: (n: NumberDraft[]) => void };

/** À qui les membres envoient l'argent : au bénéficiaire du tour, ou au président (spec/president-collecteur.md). */
export function PayoutFields({ mode, setMode, numbers, setNumbers }: Props) {
  const change = (i: number, part: Partial<NumberDraft>) => setNumbers(numbers.map((n, j) => (j === i ? { ...n, ...part } : n)));
  return (
    <>
      <Choices
        title={tr("Les membres envoient l'argent :")}
        value={mode}
        onChange={setMode}
        options={[
          { value: "direct_to_beneficiary", icon: "user", label: tr("À la personne dont c'est le tour"), detail: tr("Le plus sûr : l'argent ne passe par personne d'autre.") },
          { value: "president", icon: "star", label: tr("Au président"), detail: tr("Tout le monde paie sur votre numéro, puis vous remettez la somme.") },
        ]}
      />
      {mode === "president" && (
        <>
          <p className="warning">{tr("L'argent passera par vous. Vous devrez le remettre à chaque tour, et tout le groupe verra si c'est fait.")}</p>
          {numbers.map((n, i) => (
            <NumberFields key={i} title={i === 0 ? tr("Votre numéro Mobile Money") : tr("Votre deuxième numéro")} number={n} change={(part) => change(i, part)} brief={i > 0} />
          ))}
          {numbers.length < 2 ? (
            <>
              <button type="button" className="secondary" onClick={() => setNumbers([...numbers, emptyNumber(numbers)])}>
                {tr("Ajouter un deuxième numéro")}
              </button>
              <small>{tr("Conseillé : il sert de secours si vous perdez le premier. Choisissez un autre opérateur.")}</small>
            </>
          ) : (
            <button type="button" className="secondary" onClick={() => setNumbers(numbers.slice(0, 1))}>
              {tr("Retirer le deuxième numéro")}
            </button>
          )}
        </>
      )}
    </>
  );
}

type FieldsProps = { title: string; number: NumberDraft; change: (part: Partial<NumberDraft>) => void; /** Sans l'explication du nom. */ brief?: boolean; /** Opérateurs déjà pris : pas proposés. */ used?: string[] };

/** Un numéro Mobile Money : opérateur, numéro, nom du compte. */
export function NumberFields({ title, number: n, change, brief, used = [] }: FieldsProps) {
  return (
    <fieldset className="choices">
      <legend>{title}</legend>
      <Select label={tr("Opérateur")} value={n.operator} onChange={(operator) => change({ operator })} options={OPERATORS.filter((o) => !used.includes(o)).map((o) => [o, METHODS[o]])} />
      <Field label={tr("Numéro de téléphone")} type="tel" placeholder="099 123 4567" value={n.phone} onChange={(e) => change({ phone: e.target.value })} />
      <Field label={tr("Nom inscrit sur le compte")} maxLength={150} value={n.holderName} onChange={(e) => change({ holderName: e.target.value })} />
      {!brief && <small>{tr("Les membres compareront ce nom avant d'envoyer l'argent.")}</small>}
    </fieldset>
  );
}

/** Arrête l'envoi, avec ce qu'il faut corriger dans les numéros. */
export function checkPayout(mode: string, numbers: NumberDraft[]) {
  const problem = mode === "president" ? numberProblem(numbers) : null;
  if (!problem) return;
  throw new Error(
    {
      phone: tr("Ce numéro n'est pas correct. Exemple : 099 123 4567."),
      holder: tr("Écrivez le nom inscrit sur le compte."),
      sameOperator: tr("Les deux numéros doivent être chez deux opérateurs différents."),
      samePhone: tr("Les deux numéros doivent être différents."),
    }[problem],
  );
}
