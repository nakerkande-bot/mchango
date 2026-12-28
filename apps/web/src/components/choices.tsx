import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";

interface Choice {
  value: string;
  label: string;
  detail?: string;
  icon?: IconName;
}

/** Un seul choix parmi quelques-uns, tous visibles : une ligne chacun, ou des cases côte à côte (`row`). */
export function Choices({ title, value, onChange, options, row }: { title: ReactNode; value: string; onChange: (v: string) => void; options: Choice[]; row?: boolean }) {
  return (
    <fieldset className={row ? "choices row-choices" : "choices"}>
      <legend>{title}</legend>
      {options.map((o) => (
        <label key={o.value} className={o.value === value ? "choice on" : "choice"}>
          <input type="radio" checked={o.value === value} onChange={() => onChange(o.value)} />
          {o.icon && <Icon name={o.icon} />}
          <span>
            <b>{o.label}</b>
            {o.detail && <small>{o.detail}</small>}
          </span>
          {!row && <span className="dot" aria-hidden="true" />}
        </label>
      ))}
    </fieldset>
  );
}
