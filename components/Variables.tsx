import { useRef, useState } from "react";
import { acceptSignedEntry, finalizeDraft, flipSign, formatRegister, toEditable, toEntry } from "@/lib/format";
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
  const lastSignChange = useRef<{ key: RegisterKey; at: number } | null>(null);
  const keepDraftOnFocus = useRef(false);
  const inputRefs = useRef<Partial<Record<RegisterKey, HTMLInputElement | null>>>({});

  function changeSign(key: RegisterKey, value: number | null) {
    const now = performance.now();
    const last = lastSignChange.current;
    if (last && last.key === key && now - last.at < 400) return;
    lastSignChange.current = { key, at: now };

    if (active === key) {
      const next = flipSign(draft);
      setDraft(next);
      onEdit(key, next);
      return;
    }
    if (value === null) {
      keepDraftOnFocus.current = true;
      setActive(key);
      setDraft("-");
      inputRefs.current[key]?.focus();
      return;
    }
    onEdit(key, toEntry(-value));
  }

  return (
    <div className="variables" role="group" aria-label="Time value registers">
      {REGISTER_KEYS.map((key) => {
        const value = registers[key];
        const editing = active === key;
        const shown = editing ? draft : value === null ? "" : formatRegister(key, value);
        const negative = editing ? draft.startsWith("-") : value !== null && value < 0;
        const copy = FIELD_COPY[key];
        const signed = key === "pv" || key === "pmt" || key === "fv";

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
              ref={(node) => {
                inputRefs.current[key] = node;
              }}
              value={shown}
              onFocus={() => {
                setActive(key);
                if (keepDraftOnFocus.current) {
                  keepDraftOnFocus.current = false;
                  return;
                }
                setDraft(value === null ? "" : toEditable(key, value));
              }}
              onChange={(event) => {
                const text = acceptSignedEntry(event.target.value);
                if (text === null) return;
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
            {signed ? (
              <button
                type="button"
                className="sign-key"
                tabIndex={-1}
                aria-label={`Change sign for ${copy.label}`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  changeSign(key, value);
                }}
                onClick={() => changeSign(key, value)}
              >
                ±
              </button>
            ) : (
              <span className="sign-key" aria-hidden="true" />
            )}
          </div>
        );
      })}
    </div>
  );
}
