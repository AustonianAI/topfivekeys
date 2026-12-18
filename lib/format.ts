import type { RegisterKey } from "@/lib/keys";

const moneyFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const rateFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 6,
});

const periodFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 4,
});

const plainFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 6,
});

const PARTIAL_ENTRY = /^-?\d*\.?\d*$/;
const COMPLETE_NUMBER = /^-?\d+(\.\d+)?$/;

function displayDigits(key: RegisterKey): number {
  if (key === "pv" || key === "pmt" || key === "fv") return 2;
  if (key === "i") return 6;
  return 4;
}

export function roundRegister(key: RegisterKey, value: number): number {
  const rounded = Number(value.toFixed(displayDigits(key)));
  return rounded === 0 ? 0 : rounded;
}

export function toEditable(key: RegisterKey, value: number): string {
  return toEntry(roundRegister(key, value));
}

export function flipSign(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("-")) {
    const rest = trimmed.slice(1);
    return rest === "" ? "" : rest;
  }
  if (trimmed === "" || trimmed === "0") return "-";
  return `-${trimmed}`;
}

export function finalizeDraft(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.endsWith(".")) return null;
  const withoutDot = trimmed.slice(0, -1);
  if (!/^-?\d+$/.test(withoutDot)) return null;
  return withoutDot;
}

export function formatRegister(key: RegisterKey, value: number): string {
  if (key === "pv" || key === "pmt" || key === "fv") return moneyFormat.format(value);
  if (key === "i") return rateFormat.format(value);
  return periodFormat.format(value);
}

export function formatDisplay(value: number, key: RegisterKey | null): string {
  if (key === null) return plainFormat.format(value);
  return formatRegister(key, value);
}

export function toEntry(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0";
  const absolute = Math.abs(value);
  if (absolute >= 1e12 || absolute < 1e-6) return value.toExponential(6);
  let text = value.toPrecision(12);
  if (text.includes("e") || text.includes("E")) text = value.toFixed(8);
  if (text.includes(".")) text = text.replace(/\.?0+$/, "");
  if (text === "-0" || text === "") return "0";
  return text;
}

export function normalizeEntry(raw: string): string {
  if (raw === "-") return "-";
  const negative = raw.startsWith("-");
  let body = negative ? raw.slice(1) : raw;
  if (body === "") return "0";
  if (body.startsWith(".")) body = `0${body}`;

  const hadDot = body.includes(".");
  const [wholeRaw, fractionRaw = ""] = body.split(".");
  let whole = wholeRaw.replace(/^0+(?=\d)/, "");
  if (whole === "") whole = "0";
  whole = whole.slice(0, 12);
  const fractionRoom = Math.max(0, 12 - whole.length);
  const fraction = fractionRaw.slice(0, fractionRoom);
  const number = hadDot ? `${whole}.${fraction}` : whole;
  if (!negative) return number;
  if (number === "0" && !hadDot) return "-0";
  return `-${number}`;
}

export function acceptSignedEntry(text: string): string | null {
  const cleaned = text.replace(/[$£€,\s]/g, "").replace(/[−–—]/g, "-");
  if (cleaned === "") return "";
  if (!/^-?\d*\.?\d*$/.test(cleaned)) return null;
  return cleaned;
}

export function sanitizePartial(text: string): string | null {
  const cleaned = text.trim().replace(/[$£€,\s]/g, "").replace(/[−–—]/g, "-");
  if (cleaned === "") return "0";
  if (!PARTIAL_ENTRY.test(cleaned)) return null;
  return normalizeEntry(cleaned);
}

export function parseEntry(entry: string): number | null {
  if (!COMPLETE_NUMBER.test(entry)) return null;
  const value = Number(entry);
  if (!Number.isFinite(value)) return null;
  return value === 0 ? 0 : value;
}

export function parseLooseNumber(text: string): number | null {
  const cleaned = text.trim().replace(/[$£€,\s]/g, "").replace(/[−–—]/g, "-");
  if (!COMPLETE_NUMBER.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return value === 0 ? 0 : value;
}

export function plainNumber(text: string): string {
  return text.replace(/,/g, "").replace(/[−–—]/g, "-").replace(/\s/g, "");
}
