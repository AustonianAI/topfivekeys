import { describe, expect, test } from "vitest";
import {
  createState,
  emptyRegisters,
  reducer,
  registersFromSearchParams,
  registersToQuery,
} from "@/lib/calculator";
import {
  acceptSignedEntry,
  finalizeDraft,
  flipSign,
  formatRegister,
  normalizeEntry,
  parseLooseNumber,
  toEntry,
} from "@/lib/format";

function enter(state: ReturnType<typeof createState>, digits: string) {
  let next = state;
  for (const character of digits) {
    next =
      character === "."
        ? reducer(next, { type: "decimal" })
        : character === "-"
          ? reducer(next, { type: "sign" })
          : reducer(next, { type: "digit", digit: character });
  }
  return next;
}

function store(state: ReturnType<typeof createState>, digits: string, key: "n" | "i" | "pv" | "pmt" | "fv") {
  return reducer(enter(state, digits), { type: "register", key });
}

describe("calculator", () => {
  test("stores a typed value and solves the empty register", () => {
    let state = createState(emptyRegisters());
    state = store(state, "360", "n");
    state = store(state, "0.5", "i");
    state = store(state, "100000", "pv");
    state = store(state, "0", "fv");

    expect(state.registers.fv).toBe(0);
    expect(state.pending).toBe(false);

    state = reducer(state, { type: "register", key: "pmt" });
    expect(state.registers.pmt).toBeCloseTo(-599.55, 2);
    expect(state.solved).toBe("pmt");
    expect(state.status).toBe("Solved for payment.");
    expect(state.error).toBeNull();
    expect(state.revision).toBe(5);
  });

  test("a typed number stores instead of solving", () => {
    let state = createState(emptyRegisters());
    state = store(state, "360", "n");
    state = store(state, "0.5", "i");
    state = store(state, "100000", "pv");
    state = store(state, "0", "fv");
    state = reducer(state, { type: "register", key: "pmt" });
    state = enter(state, "1");
    state = reducer(state, { type: "register", key: "pmt" });
    expect(state.registers.pmt).toBe(1);
    expect(state.solved).toBeNull();
  });

  test("names the registers still empty", () => {
    let state = createState(emptyRegisters());
    state = store(state, "360", "n");
    state = reducer(state, { type: "register", key: "pmt" });
    expect(state.error).toBe("Enter i, PV, and FV, then press PMT.");
  });

  test("requires opposite signs when solving for interest", () => {
    let state = createState(emptyRegisters());
    state = store(state, "12", "n");
    state = store(state, "100", "pv");
    state = store(state, "10", "pmt");
    state = store(state, "50", "fv");
    state = reducer(state, { type: "register", key: "i" });
    expect(state.error).toBe("Use opposite signs for money in and money out.");
  });

  test("clears the registers and undoes it", () => {
    let state = createState(emptyRegisters());
    state = store(state, "360", "n");
    state = store(state, "0.5", "i");
    const revision = state.revision;
    state = reducer(state, { type: "clearFinance" });
    expect(state.registers).toEqual(emptyRegisters());
    expect(state.status).toBeNull();
    state = reducer(state, { type: "undo" });
    expect(state.registers.n).toBe(360);
    expect(state.registers.i).toBe(0.5);
    expect(state.status).toBe("Registers restored.");
    expect(state.undo).toBeNull();
    expect(state.revision).toBe(revision + 2);
  });

  test("pastes a signed number and rejects words", () => {
    let state = reducer(createState(emptyRegisters()), { type: "paste", text: "-1,000.50" });
    expect(state.pending).toBe(true);
    expect(state.entry).toBe("-1000.5");
    state = reducer(state, { type: "register", key: "pv" });
    expect(state.registers.pv).toBe(-1000.5);

    state = reducer(state, { type: "paste", text: "nope" });
    expect(state.error).toBe("Paste a number such as -599.55.");
  });

  test("change sign stores a negative present value", () => {
    let state = enter(createState(emptyRegisters()), "100-");
    state = reducer(state, { type: "register", key: "pv" });
    expect(state.registers.pv).toBe(-100);
  });

  test("round-trips stored registers through the query string, including zero", () => {
    const registers = { n: 360, i: 0.5, pv: 100000, pmt: null, fv: 0 };
    const query = registersToQuery(registers);
    expect(query).toBe("?n=360&i=0.5&pv=100000&fv=0");
    expect(registersFromSearchParams(new URLSearchParams(query))).toEqual(registers);
  });

  test("backspace edits the rounded display", () => {
    let state = store(createState(emptyRegisters()), "360", "n");
    state = store(state, "0.5", "i");
    state = store(state, "100000", "pv");
    state = store(state, "0", "fv");
    state = reducer(state, { type: "register", key: "pmt" });
    state = reducer(state, { type: "backspace" });
    expect(state.pending).toBe(true);
    expect(state.entry).toBe("-599.5");
  });

  test("keeps full precision so a solved payment inverts to the present value", () => {
    let state = store(createState(emptyRegisters()), "360", "n");
    state = store(state, "0.5", "i");
    state = store(state, "100000", "pv");
    state = store(state, "0", "fv");
    state = reducer(state, { type: "register", key: "pmt" });
    state = reducer(state, { type: "register", key: "pv" });
    expect(state.registers.pv).toBeCloseTo(100000, 2);
  });

  test("a trailing decimal commits as a whole number when the field is left", () => {
    expect(finalizeDraft("6.")).toBe("6");
    expect(finalizeDraft("200000.")).toBe("200000");
    expect(finalizeDraft(".")).toBeNull();
    expect(finalizeDraft("6.5")).toBeNull();
    expect(flipSign("10000")).toBe("-10000");
    expect(flipSign("-10000")).toBe("10000");
    expect(flipSign("")).toBe("-");
    expect(toEntry(1e12).includes("e")).toBe(false);
    expect(parseLooseNumber(toEntry(1e12))).toBe(1e12);
    expect(toEntry(1e-7).includes("e")).toBe(false);
    expect(parseLooseNumber(toEntry(1e-7))).toBeCloseTo(1e-7, 10);
    expect(acceptSignedEntry("-1,000.50")).toBe("-1000.50");
    expect(acceptSignedEntry("10a")).toBeNull();
  });

  test("edits a field directly and clears it when emptied", () => {
    let state = reducer(createState(emptyRegisters()), { type: "edit", key: "n", text: "360" });
    expect(state.registers.n).toBe(360);
    state = reducer(state, { type: "edit", key: "i", text: "0." });
    expect(state.registers.i).toBeNull();
    state = reducer(state, { type: "edit", key: "i", text: "0.5" });
    expect(state.registers.i).toBe(0.5);
    state = reducer(state, { type: "edit", key: "n", text: "" });
    expect(state.registers.n).toBeNull();
  });

  test("typing onto a formatted result starts a new entry", () => {
    let state = store(createState(emptyRegisters()), "100000", "pv");
    state = reducer(state, { type: "input", text: "100,000.005" });
    expect(state.pending).toBe(true);
    expect(state.entry).toBe("5");
  });

  test("formats money to cents and keeps an empty register distinct from zero", () => {
    expect(formatRegister("pv", 100000)).toBe("100,000.00");
    expect(formatRegister("pmt", -599.55)).toBe("-599.55");
    expect(formatRegister("i", 0.5)).toBe("0.5");
    expect(formatRegister("i", 9.999999999997)).toBe("10");
    expect(normalizeEntry("00.50")).toBe("0.50");
    expect(normalizeEntry("-01")).toBe("-1");
  });
});
