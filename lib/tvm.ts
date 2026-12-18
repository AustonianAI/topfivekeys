import { REGISTER_KEYS, type RegisterKey } from "@/lib/keys";

/**
 * Time value of money.
 * r = i / 100
 * End:   0 = PV + PMT * a + FV * (1 + r)^(-n)
 * Begin: 0 = PV + PMT * (1 + r) * a + FV * (1 + r)^(-n)
 * a = (1 - (1 + r)^(-n)) / r, and a = n when r = 0.
 * Money in and money out have opposite signs.
 */
export class TvmError extends Error {
  readonly code: "NoSolution" | "NoConvergence";

  constructor(code: "NoSolution" | "NoConvergence", message: string) {
    super(message);
    this.name = "TvmError";
    this.code = code;
  }
}

export type TvmKnown = Partial<Record<RegisterKey, number>>;

export type AnnuityMode = "end" | "begin";

function timing(mode: AnnuityMode): 0 | 1 {
  return mode === "begin" ? 1 : 0;
}

const SERIES_LIMIT = 1e-5;

type Parts = {
  v: number;
  a: number;
  dv: number;
  da: number;
};

function parts(r: number, n: number): Parts {
  if (!(1 + r > 0) || !Number.isFinite(n) || !Number.isFinite(r)) {
    throw new TvmError("NoSolution", "No solution.");
  }

  if (Math.abs(r) < SERIES_LIMIT) {
    const n2 = (n * (n + 1)) / 2;
    const n3 = (n * (n + 1) * (n + 2)) / 6;
    const r2 = r * r;
    return {
      v: 1 - n * r + n2 * r2 - n3 * r2 * r,
      a: n - n2 * r + n3 * r2,
      dv: -n + 2 * n2 * r - 3 * n3 * r2,
      da: -n2 + 2 * n3 * r,
    };
  }

  const v = Math.pow(1 + r, -n);
  const a = (1 - v) / r;
  const inv1 = v / (1 + r);
  return {
    v,
    a,
    dv: -n * inv1,
    da: (n * r * inv1 - 1 + v) / (r * r),
  };
}

function residual(r: number, n: number, pv: number, pmt: number, fv: number, mode: AnnuityMode): number {
  const { v, a } = parts(r, n);
  return pv + pmt * (1 + r * timing(mode)) * a + fv * v;
}

function slope(r: number, n: number, pmt: number, fv: number, mode: AnnuityMode): number {
  const { a, dv, da } = parts(r, n);
  const type = timing(mode);
  return pmt * (type * a + (1 + r * type) * da) + fv * dv;
}

function requireFinite(known: TvmKnown, unknown: RegisterKey): Record<RegisterKey, number> {
  const values = {} as Record<RegisterKey, number>;
  for (const key of REGISTER_KEYS) {
    if (key === unknown) continue;
    const value = known[key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TvmError("NoSolution", "Missing value.");
    }
    values[key] = value;
  }
  values[unknown] = 0;
  return values;
}

function hasOppositeSigns(pv: number, pmt: number, fv: number): boolean {
  const signs = [pv, pmt, fv].filter((value) => value !== 0).map(Math.sign);
  return signs.some((sign) => sign > 0) && signs.some((sign) => sign < 0);
}

function solvePayment(n: number, i: number, pv: number, fv: number, mode: AnnuityMode): number {
  const r = i / 100;
  const { v, a } = parts(r, n);
  const factor = (1 + r * timing(mode)) * a;
  if (Math.abs(factor) < 1e-12) {
    throw new TvmError("NoSolution", "No solution.");
  }
  return (-pv - fv * v) / factor;
}

function solvePresent(n: number, i: number, pmt: number, fv: number, mode: AnnuityMode): number {
  const r = i / 100;
  const { v, a } = parts(r, n);
  return -pmt * (1 + r * timing(mode)) * a - fv * v;
}

function solveFuture(n: number, i: number, pv: number, pmt: number, mode: AnnuityMode): number {
  const r = i / 100;
  const { v, a } = parts(r, n);
  if (Math.abs(v) < 1e-15) {
    throw new TvmError("NoSolution", "No solution.");
  }
  return (-pv - pmt * (1 + r * timing(mode)) * a) / v;
}

function solvePeriods(i: number, pv: number, pmt: number, fv: number, mode: AnnuityMode): number {
  if (!hasOppositeSigns(pv, pmt, fv)) {
    throw new TvmError("NoSolution", "No solution.");
  }
  const r = i / 100;
  if (Math.abs(r) < 1e-12) {
    if (pmt === 0) throw new TvmError("NoSolution", "No solution.");
    return -(pv + fv) / pmt;
  }
  if (!(1 + r > 0)) throw new TvmError("NoSolution", "No solution.");
  const payment = pmt * (1 + r * timing(mode));
  const numerator = payment - fv * r;
  const denominator = payment + pv * r;
  if (denominator === 0 || numerator / denominator <= 0) {
    throw new TvmError("NoSolution", "No solution.");
  }
  const periods = Math.log(numerator / denominator) / Math.log(1 + r);
  if (!Number.isFinite(periods)) throw new TvmError("NoSolution", "No solution.");
  return periods;
}

function solveRate(n: number, pv: number, pmt: number, fv: number, mode: AnnuityMode): number {
  if (!hasOppositeSigns(pv, pmt, fv)) {
    throw new TvmError("NoSolution", "No solution.");
  }

  const scale = Math.max(1, Math.abs(pv), Math.abs(fv), Math.abs(pmt) * Math.max(1, Math.abs(n)));
  const tolerance = 1e-8 * scale;

  try {
    if (Math.abs(residual(0, n, pv, pmt, fv, mode)) <= tolerance) return 0;
  } catch (error) {
    if (!(error instanceof TvmError)) throw error;
  }

  const seeds = [0.005, 0.01, 0.001, 0.02, 0.05, 0.1, -0.01, 0.2, -0.05, 0.5, -0.2, 1];

  for (const seed of seeds) {
    let rate = seed;
    let settled = false;
    for (let step = 0; step < 60; step += 1) {
      let value: number;
      let derivative: number;
      try {
        value = residual(rate, n, pv, pmt, fv, mode);
        derivative = slope(rate, n, pmt, fv, mode);
      } catch (error) {
        if (error instanceof TvmError) break;
        throw error;
      }
      if (!Number.isFinite(value) || !Number.isFinite(derivative)) break;
      if (Math.abs(value) <= tolerance) {
        settled = true;
        break;
      }
      if (Math.abs(derivative) < 1e-14) break;
      const delta = value / derivative;
      if (!Number.isFinite(delta)) break;
      rate -= delta;
      if (rate <= -0.999999) rate = -0.999999;
      if (Math.abs(delta) < 1e-14) {
        settled = Math.abs(value) <= tolerance * 100;
        break;
      }
    }
    if (!settled) continue;
    try {
      if (rate > -1 && Math.abs(residual(rate, n, pv, pmt, fv, mode)) <= tolerance) {
        return rate * 100;
      }
    } catch (error) {
      if (!(error instanceof TvmError)) throw error;
    }
  }

  throw new TvmError("NoConvergence", "No rate found.");
}

export function solveTvm(known: TvmKnown, unknown: RegisterKey, mode: AnnuityMode = "end"): number {
  const values = requireFinite(known, unknown);
  switch (unknown) {
    case "pmt":
      return solvePayment(values.n, values.i, values.pv, values.fv, mode);
    case "pv":
      return solvePresent(values.n, values.i, values.pmt, values.fv, mode);
    case "fv":
      return solveFuture(values.n, values.i, values.pv, values.pmt, mode);
    case "n":
      return solvePeriods(values.i, values.pv, values.pmt, values.fv, mode);
    case "i":
      return solveRate(values.n, values.pv, values.pmt, values.fv, mode);
  }
}
