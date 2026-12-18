export const REGISTER_KEYS = ["n", "i", "pv", "pmt", "fv"] as const;

export type RegisterKey = (typeof REGISTER_KEYS)[number];

export type Registers = Record<RegisterKey, number | null>;

export const REGISTER_TOKENS: Record<RegisterKey, string> = {
  n: "n",
  i: "i",
  pv: "PV",
  pmt: "PMT",
  fv: "FV",
};
