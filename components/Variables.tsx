import { useState } from "react";
import { finalizeDraft, formatRegister, toEditable } from "@/lib/format";
import { REGISTER_KEYS, REGISTER_TOKENS, type RegisterKey, type Registers } from "@/lib/keys";

const FIELD_COPY: Record<RegisterKey, { label: string; solve: string; shortcut: string }> = {
  n: { label: "Periods", solve: "Solve for periods", shortcut: "n" },
  i: { label: "Interest rate per period", solve: "Solve for interest", shortcut: "i" },
  pv: { label: "Present value", solve: "Solve for present value", shortcut: "p" },
  pmt: { label: "Payment", solve: "Solve for payment", shortcut: "m" },
  fv: { label: "Future value", solve: "Solve for future value", shortcut: "f" },
};

type VariablesProps = {
  registers: Registers;
  solved: RegisterKey | null;
  onEdit: (key: RegisterKey, text: string) => void;
  onSolve: (key: RegisterKey) => void;
};

export function Variables({ registers, solved, onEdit, onSolve }: VariablesProps) {
  const [active, setActive] = useState<RegisterKey | null>(null);
  const [draft, setDraft] = useState("");

  return (
    <div className="variables" role="group" aria-label="Time value registers">
      {REGISTER_KEYS.map((key) => {
        const value = registers[key];
        const editing = active === key;
        const shown = editing ? draft : value === null ? "" : formatRegister(key, value);
        const negative = editing ? draft.startsWith("-") : value !== null && value < 0;
        const copy = FIELD_COPY[key];

        return (
          <div key={key} className={solved === key ? "variable is-solved" : "variable"}>
            <button
              type="button"
              className="variable-key"
              tabIndex={-1}
              aria-label={copy.solve}
              aria-keyshortcuts={copy.shortcut}
              aria-current={solved === key ? "true" : undefined}
              onClick={() => onSolve(key)}
            >
              <span translate="no">{REGISTER_TOKENS[key]}</span>
            </button>
            <input
              id={`field-${key}`}
              name={key}
              className={negative ? "variable-input is-negative" : "variable-input"}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              aria-label={copy.label}
              data-register={key}
              value={shown}
              onFocus={() => {
                setActive(key);
                setDraft(value === null ? "" : toEditable(key, value));
              }}
              onChange={(event) => {
                const text = event.target.value;
                setDraft(text);
                onEdit(key, text);
              }}
              onBlur={() => {
                const committed = finalizeDraft(draft);
                if (committed !== null) onEdit(key, committed);
                setActive((current) => (current === key ? null : current));
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                event.currentTarget.blur();
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
