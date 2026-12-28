"use client";

import { tr } from "@/lib/i18n";
import { Select } from "@/components/ui-extra";

export function FeeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Select label={tr("Part du président")} value={value} onChange={onChange} options={Array.from({ length: 11 }, (_, i) => [String(i * 100), i ? tr("{1} % de la mise", i) : tr("Aucune")])} />;
}

/** Travailleurs, chaque mois : le tour tombe le jour de la paie. */
export function Payday(p: { day: string; setDay: (v: string) => void; shift: string; setShift: (v: string) => void }) {
  return (
    <>
      <Select
        label={tr("Jour de paie")}
        value={p.day}
        onChange={p.setDay}
        options={[["", tr("Pas de jour de paie")], ...Array.from({ length: 30 }, (_, i) => [String(i + 1), tr("Le {1}", i + 1)] as [string, string]), ["31", tr("Le dernier jour du mois")]]}
      />
      {p.day && (
        <Select
          label={tr("Si ce jour est un dimanche ou un jour férié")}
          value={p.shift}
          onChange={p.setShift}
          options={[["before", tr("Avancer au jour ouvré précédent")], ["after", tr("Reporter au jour ouvré suivant")]]}
        />
      )}
    </>
  );
}
