import {
  formatDisplay,
  normalizeEntry,
  roundRegister,
  parseEntry,
  parseLooseNumber,
  plainNumber,
  sanitizePartial,
  toEntry,
} from "@/lib/format";
import { REGISTER_KEYS, REGISTER_TOKENS, type RegisterKey, type Registers } from "@/lib/keys";
import { solveTvm, TvmError, type AnnuityMode, type TvmKnown } from "@/lib/tvm";

const SOLVED_STATUS: Record<RegisterKey, string> = {
  n: "Solved for periods.",
  i: "Solved for interest.",
  pv: "Solved for present value.",
  pmt: "Solved for payment.",
  fv: "Solved for future value.",
};

export type Snapshot = {
  registers: Registers;
  displayValue: number;
  displayKey: RegisterKey | null;
  solved: RegisterKey | null;
};

export type CalculatorState = {
  registers: Registers;
  pending: boolean;
  entry: string;
  displayValue: number;
  displayKey: RegisterKey | null;
  error: string | null;
  status: string | null;
  solved: RegisterKey | null;
  undo: Snapshot | null;
  revision: number;
  mode: AnnuityMode;
};

export type CalculatorAction =
  | { type: "digit"; digit: string }
  | { type: "decimal" }
  | { type: "sign" }
  | { type: "backspace" }
  | { type: "paste"; text: string }
  | { type: "input"; text: string }
  | { type: "clearEntry" }
  | { type: "clearFinance" }
  | { type: "undo" }
  | { type: "register"; key: RegisterKey }
  | { type: "edit"; key: RegisterKey; text: string }
  | { type: "mode"; mode: AnnuityMode };

export function emptyRegisters(): Registers {
  return { n: null, i: null, pv: null, pmt: null, fv: null };
}

function cloneRegisters(registers: Registers): Registers {
  return {
    n: registers.n,
    i: registers.i,
    pv: registers.pv,
    pmt: registers.pmt,
    fv: registers.fv,
  };
}

export function createState(registers: Registers, mode: AnnuityMode = "end"): CalculatorState {
  return {
    registers: cloneRegisters(registers),
    pending: false,
    entry: "0",
    displayValue: 0,
    displayKey: null,
    error: null,
    status: null,
    solved: null,
    undo: null,
    revision: 0,
    mode,
  };
}

export function isNegativeDisplay(state: CalculatorState): boolean {
  if (state.pending) return state.entry.startsWith("-");
  return state.displayValue < 0;
}

export function registersToQuery(registers: Registers, mode: AnnuityMode = "end"): string {
  const params = new URLSearchParams();
  for (const key of REGISTER_KEYS) {
    const value = registers[key];
    if (value !== null) params.set(key, toEntry(value));
  }
  if (mode === "begin") params.set("mode", "begin");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function modeFromSearchParams(params: { get(name: string): string | null }): AnnuityMode {
  return params.get("mode") === "begin" ? "begin" : "end";
}

export function registersFromSearchParams(params: { get(name: string): string | null }): Registers {
  const registers = emptyRegisters();
  for (const key of REGISTER_KEYS) {
    const raw = params.get(key);
    if (raw === null || raw === "") continue;
    const value = parseLooseNumber(raw);
    if (value === null) continue;
    registers[key] = value;
  }
  return registers;
}

function appendDigit(entry: string, digit: string): string {
  if (entry === "0") return normalizeEntry(digit);
  if (entry === "-0" || entry === "-") return normalizeEntry(`-${digit}`);
  return normalizeEntry(`${entry}${digit}`);
}

function applyDecimal(entry: string): string {
  if (entry.includes(".")) return entry;
  if (entry === "-") return "-0.";
  return normalizeEntry(`${entry}.`);
}

function toggleSign(entry: string): string {
  if (entry.startsWith("-")) {
    const rest = entry.slice(1);
    return rest === "" ? "0" : rest;
  }
  if (entry === "0") return "-0";
  return `-${entry}`;
}

function erase(entry: string): string {
  if (entry.length <= 1 || entry === "-0") return "0";
  const next = entry.slice(0, -1);
  if (next === "-" || next === "") return "0";
  return next;
}

function typing(state: CalculatorState, entry: string): CalculatorState {
  return {
    ...state,
    pending: true,
    entry,
    error: null,
    status: null,
    solved: null,
  };
}

function listMissing(missing: RegisterKey[]): string {
  const names = missing.map((key) => REGISTER_TOKENS[key]);
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function hasOppositeSigns(pv: number, pmt: number, fv: number): boolean {
  const signs = [pv, pmt, fv].filter((value) => value !== 0).map(Math.sign);
  return signs.some((sign) => sign > 0) && signs.some((sign) => sign < 0);
}

function storeRegister(state: CalculatorState, key: RegisterKey): CalculatorState {
  const value = parseEntry(state.entry);
  if (value === null) {
    return {
      ...state,
      error: `Enter a number, then press ${REGISTER_TOKENS[key]}.`,
      status: null,
    };
  }
  return {
    ...state,
    registers: { ...state.registers, [key]: value },
    pending: false,
    entry: "0",
    displayValue: value,
    displayKey: key,
    solved: null,
    error: null,
    status: null,
    revision: state.revision + 1,
  };
}

function solveRegister(state: CalculatorState, key: RegisterKey): CalculatorState {
  const missing: RegisterKey[] = [];
  const known: TvmKnown = {};
  for (const name of REGISTER_KEYS) {
    if (name === key) continue;
    const value = state.registers[name];
    if (value === null) missing.push(name);
    else known[name] = value;
  }

  if (missing.length > 0) {
    return {
      ...state,
      error: `Enter ${listMissing(missing)}, then press ${REGISTER_TOKENS[key]}.`,
      status: null,
    };
  }

  if (
    (key === "n" || key === "i") &&
    !hasOppositeSigns(known.pv ?? 0, known.pmt ?? 0, known.fv ?? 0)
  ) {
    return {
      ...state,
      error: "Use opposite signs for money in and money out.",
      status: null,
    };
  }

  try {
    const result = roundRegister(key, solveTvm(known, key, state.mode));
    if (!Number.isFinite(result)) {
      return {
        ...state,
        error: "No solution for these values. Check the signs and try again.",
        status: null,
      };
    }
    return {
      ...state,
      registers: { ...state.registers, [key]: result },
      pending: false,
      entry: "0",
      displayValue: result,
      displayKey: key,
      solved: key,
      error: null,
      status: SOLVED_STATUS[key],
      revision: state.revision + 1,
    };
  } catch (error) {
    if (error instanceof TvmError && error.code === "NoConvergence") {
      return {
        ...state,
        error: "No rate found. Check the signs and the values.",
        status: null,
      };
    }
    return {
      ...state,
      error: "No solution for these values. Check the signs and try again.",
      status: null,
    };
  }
}

function editRegister(state: CalculatorState, key: RegisterKey, text: string): CalculatorState {
  const raw = text.trim().replace(/[$£€,\s]/g, "").replace(/[−–—]/g, "-");
  if (raw === "") {
    if (state.registers[key] === null) {
      return { ...state, error: null, status: null };
    }
    return {
      ...state,
      registers: { ...state.registers, [key]: null },
      solved: state.solved === key ? null : state.solved,
      error: null,
      status: null,
      revision: state.revision + 1,
    };
  }
  if (!/^-?\d*\.?\d*$/.test(raw) || raw === "-" || raw === "." || raw === "-." || raw.endsWith(".")) {
    return state;
  }
  const value = parseEntry(raw);
  if (value === null || state.registers[key] === value) {
    return value === null ? state : { ...state, error: null, status: null };
  }
  return {
    ...state,
    registers: { ...state.registers, [key]: value },
    pending: false,
    entry: "0",
    displayValue: value,
    displayKey: key,
    solved: null,
    error: null,
    status: null,
    revision: state.revision + 1,
  };
}

function replaceFromFormattedInput(state: CalculatorState, next: string): CalculatorState | null {
  if (state.pending) return null;
  const previous = plainNumber(formatDisplay(state.displayValue, state.displayKey));
  if (!next.startsWith(previous) || next.length !== previous.length + 1) return null;
  const added = next.slice(-1);
  if (added >= "0" && added <= "9") return reducer(state, { type: "digit", digit: added });
  if (added === ".") return reducer(state, { type: "decimal" });
  return null;
}

export function reducer(state: CalculatorState, action: CalculatorAction): CalculatorState {
  switch (action.type) {
    case "digit": {
      if (!/^\d$/.test(action.digit)) return state;
      const entry = state.pending ? state.entry : "0";
      const next = appendDigit(entry, action.digit);
      if (state.pending && next === state.entry) return state;
      return typing(state, next);
    }
    case "decimal": {
      const entry = state.pending ? state.entry : "0";
      return typing(state, applyDecimal(entry));
    }
    case "sign": {
      const entry = state.pending
        ? state.entry
        : plainNumber(formatDisplay(state.displayValue, state.displayKey));
      return typing(state, toggleSign(entry));
    }
    case "backspace": {
      const entry = state.pending
        ? state.entry
        : plainNumber(formatDisplay(state.displayValue, state.displayKey));
      return typing(state, erase(entry));
    }
    case "paste": {
      const value = parseLooseNumber(action.text);
      if (value === null) {
        return {
          ...state,
          error: "Paste a number such as -599.55.",
          status: null,
        };
      }
      return typing(state, toEntry(value));
    }
    case "input": {
      const next = sanitizePartial(action.text);
      if (next === null) {
        return {
          ...state,
          error: "Enter a number such as 0.5 or -100.",
          status: null,
        };
      }
      const replaced = replaceFromFormattedInput(state, next);
      if (replaced) return replaced;
      if (state.pending && next === state.entry) return state;
      return typing(state, next);
    }
    case "clearEntry":
      return {
        ...state,
        pending: false,
        entry: "0",
        displayValue: 0,
        displayKey: null,
        error: null,
        status: null,
        solved: null,
      };
    case "clearFinance":
      return {
        ...createState(emptyRegisters(), state.mode),
        undo: {
          registers: cloneRegisters(state.registers),
          displayValue: state.displayValue,
          displayKey: state.displayKey,
          solved: state.solved,
        },
        status: null,
        revision: state.revision + 1,
      };
    case "undo": {
      if (!state.undo) return state;
      return {
        ...state,
        registers: cloneRegisters(state.undo.registers),
        displayValue: state.undo.displayValue,
        displayKey: state.undo.displayKey,
        solved: state.undo.solved,
        pending: false,
        entry: "0",
        error: null,
        status: "Registers restored.",
        undo: null,
        revision: state.revision + 1,
      };
    }
    case "mode":
      if (state.mode === action.mode) return state;
      return {
        ...state,
        mode: action.mode,
        solved: null,
        error: null,
        status: null,
        revision: state.revision + 1,
      };
    case "edit":
      return editRegister(state, action.key, action.text);
    case "register":
      return state.pending ? storeRegister(state, action.key) : solveRegister(state, action.key);
  }
}
