import { describe, expect, test } from "vitest";
import { solveTvm, TvmError } from "@/lib/tvm";

function beginResidual(n: number, i: number, pv: number, pmt: number, fv: number): number {
  const rate = i / 100;
  let total = pv + fv / Math.pow(1 + rate, n);
  for (let period = 1; period <= n; period += 1) {
    total += pmt / Math.pow(1 + rate, period - 1);
  }
  return total;
}

function residual(n: number, i: number, pv: number, pmt: number, fv: number): number {
  const rate = i / 100;
  if (Math.abs(rate) < 1e-12) return pv + pmt * n + fv;
  let total = pv + fv / Math.pow(1 + rate, n);
  for (let period = 1; period <= n; period += 1) {
    total += pmt / Math.pow(1 + rate, period);
  }
  return total;
}

describe("solveTvm", () => {
  test("solves a 30-year monthly mortgage payment", () => {
    const payment = solveTvm({ n: 360, i: 0.5, pv: 100000, fv: 0 }, "pmt");
    expect(payment).toBeCloseTo(-599.55, 2);
    expect(Math.abs(residual(360, 0.5, 100000, payment, 0))).toBeLessThan(0.02);
  });

  test("inverts present value, periods, interest, and future value", () => {
    const payment = solveTvm({ n: 360, i: 0.5, pv: 100000, fv: 0 }, "pmt");
    expect(solveTvm({ n: 360, i: 0.5, pmt: payment, fv: 0 }, "pv")).toBeCloseTo(100000, 2);
    expect(solveTvm({ i: 0.5, pv: 100000, pmt: payment, fv: 0 }, "n")).toBeCloseTo(360, 4);
    expect(solveTvm({ n: 360, pv: 100000, pmt: payment, fv: 0 }, "i")).toBeCloseTo(0.5, 4);

    const future = solveTvm({ n: 360, i: 0.5, pv: 100000, pmt: payment }, "fv");
    expect(future).toBeCloseTo(0, 2);
  });

  test("solves a zero interest rate", () => {
    expect(solveTvm({ n: 10, i: 0, pv: 1000, fv: 0 }, "pmt")).toBeCloseTo(-100, 8);
    expect(solveTvm({ n: 10, pv: 1000, pmt: -100, fv: 0 }, "i")).toBeCloseTo(0, 6);
    expect(solveTvm({ i: 0, pv: 1000, pmt: -100, fv: 0 }, "n")).toBeCloseTo(10, 8);
  });

  test("shifts payments to the beginning of the period", () => {
    const payment = solveTvm({ n: 360, i: 0.5, pv: 100000, fv: 0 }, "pmt", "begin");
    expect(payment).toBeCloseTo(-596.57, 2);
    expect(Math.abs(beginResidual(360, 0.5, 100000, payment, 0))).toBeLessThan(0.05);

    const future = solveTvm({ n: 12, i: 1, pv: 0, pmt: -100 }, "fv", "begin");
    expect(future).toBeCloseTo(1280.93, 2);
    expect(solveTvm({ n: 12, pv: 0, pmt: -100, fv: future }, "i", "begin")).toBeCloseTo(1, 4);
  });

  test("accumulates an ordinary annuity", () => {
    const future = solveTvm({ n: 12, i: 1, pv: 0, pmt: -100 }, "fv");
    expect(future).toBeCloseTo(1268.25, 2);
    expect(Math.abs(residual(12, 1, 0, -100, future))).toBeLessThan(0.01);
  });

  test("rejects cash flows that never change sign", () => {
    expect(() => solveTvm({ n: 12, pv: 100, pmt: 10, fv: 50 }, "i")).toThrow(TvmError);
    try {
      solveTvm({ n: 12, pv: 100, pmt: 10, fv: 50 }, "n");
      expect.unreachable("same-sign periods should fail");
    } catch (error) {
      expect(error).toBeInstanceOf(TvmError);
      expect((error as TvmError).code).toBe("NoSolution");
    }
  });

  test("rejects an undefined payment at zero periods", () => {
    expect(() => solveTvm({ n: 0, i: 5, pv: 10, fv: 10 }, "pmt")).toThrow(TvmError);
  });
});
