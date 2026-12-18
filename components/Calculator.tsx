"use client";

import { useEffect, useMemo, useReducer, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Variables } from "@/components/Variables";
import {
  createState,
  modeFromSearchParams,
  reducer,
  registersFromSearchParams,
  registersToQuery,
} from "@/lib/calculator";
import { type RegisterKey, type Registers } from "@/lib/keys";
import type { AnnuityMode } from "@/lib/tvm";

const SHORTCUTS: Record<string, RegisterKey> = {
  n: "n",
  i: "i",
  p: "pv",
  m: "pmt",
  f: "fv",
};

export function CalculatorRoute() {
  const params = useSearchParams();
  const initialRegisters = useMemo(() => registersFromSearchParams(params), [params]);
  const initialMode = useMemo(() => modeFromSearchParams(params), [params]);
  return <Calculator initialRegisters={initialRegisters} initialMode={initialMode} />;
}

export function Calculator({
  initialRegisters,
  initialMode = "end",
}: {
  initialRegisters: Registers;
  initialMode?: AnnuityMode;
}) {
  const [state, dispatch] = useReducer(
    reducer,
    { registers: initialRegisters, mode: initialMode },
    ({ registers, mode }) => createState(registers, mode),
  );
  const message = state.error ?? state.status;
  const optionsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const options = optionsRef.current;
      if (!options?.open) return;
      if (event.target instanceof Node && options.contains(event.target)) return;
      options.open = false;
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    if (state.revision === 0) return;
    const query = registersToQuery(state.registers, state.mode);
    const next = query ? `/${query}` : "/";
    if (`${window.location.pathname}${window.location.search}` === next) return;
    window.history.replaceState(null, "", next);
  }, [state.revision, state.registers, state.mode]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const register = SHORTCUTS[event.key.toLowerCase()];
      if (!register) return;
      event.preventDefault();
      dispatch({ type: "register", key: register });
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch]);

  return (
    <div className="calculator-block">
      <main id="calculator" className="instrument" tabIndex={-1} aria-label="Financial calculator">
        <div className="toolbar">
          <div className="toolbar-lead">
            <details className="options" ref={optionsRef}>
              <summary>Options</summary>
              <div className="options-panel">
                <p className="options-label">Payment timing</p>
                <div className="mode-toggle" role="group" aria-label="Payment timing">
                  <button
                    type="button"
                    aria-pressed={state.mode === "begin"}
                    className={state.mode === "begin" ? "is-selected" : undefined}
                    onClick={() => dispatch({ type: "mode", mode: "begin" })}
                  >
                    Beginning
                  </button>
                  <button
                    type="button"
                    aria-pressed={state.mode === "end"}
                    className={state.mode === "end" ? "is-selected" : undefined}
                    onClick={() => dispatch({ type: "mode", mode: "end" })}
                  >
                    End
                  </button>
                </div>
              </div>
            </details>
            {state.mode === "begin" ? <p className="mode-flag">Beginning</p> : null}
          </div>
          <button type="button" className="clear-button" onClick={() => dispatch({ type: "clearFinance" })}>
            Clear
          </button>
        </div>
        <Variables
          registers={state.registers}
          solved={state.solved}
          onEdit={(key, text) => dispatch({ type: "edit", key, text })}
          onSolve={(key) => dispatch({ type: "register", key })}
        />
        <p
          id="calc-status"
          className={state.error ? "status is-error" : "status"}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {message}
        </p>
      </main>
      <p className="how-to">Set 4 values, click the 5th to solve.</p>
      <footer className="site-footer">
        <a className="github-link" href="https://github.com/AustonianAI/topfivekeys">
          <svg aria-hidden="true" viewBox="0 0 16 16" width="20" height="20">
            <path
              fill="currentColor"
              d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"
            />
          </svg>
          <span>GitHub</span>
        </a>
      </footer>
    </div>
  );
}
