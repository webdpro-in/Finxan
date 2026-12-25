import { D, type Dec } from "./money";
import type { Currency, Value } from "./types";

const SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Rounds to `places` and drops trailing zeros. */
export function trim(value: Dec, places = 2): string {
  const s = value.toFixed(places);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** 12,34,567.89 for INR and 1,234,567.89 for USD. */
export function group(value: Dec, currency: Currency, places = 2): string {
  const [whole = "0", frac] = value.abs().toFixed(places).split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const head = currency === "INR" ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") : rest.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (head ? `${head},` : "") + last3 + (frac && +frac ? `.${frac}` : "");
}

const UNITS: Record<Currency, [string, string][]> = {
  INR: [["10000000", " cr"], ["100000", " lakh"]],
  USD: [["1000000000", "B"], ["1000000", "M"], ["1000", "K"]],
};

export function formatMoney(value: Dec, currency: Currency, style: "short" | "full" = "short"): string {
  const abs = value.abs();
  const sign = value.isNegative() && !value.isZero() ? "−" : "";
  if (style === "full") return sign + SYMBOL[currency] + group(abs, currency);
  for (const [i, [size, name]] of UNITS[currency].entries()) {
    const scaled = abs.div(size);
    // Move up a unit when the smaller one would round to it: 99.9999 lakh reads "1 cr", not "100 lakh".
    const smaller = UNITS[currency][i + 1]?.[0];
    const rounded = smaller ? abs.div(smaller).toDecimalPlaces(2).times(smaller) : abs;
    if (rounded.gte(size)) {
      const text = trim(scaled);
      return sign + SYMBOL[currency] + (scaled.gte(1000) ? group(new D(text), currency) : text) + name;
    }
  }
  return sign + SYMBOL[currency] + group(abs, currency, abs.gte(100) ? 0 : 2);
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${+d!} ${MONTHS[+m! - 1]} ${y}`;
}
export const formatMonth = (iso: string): string => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(2, 4)}`;

export function formatValue(value: Value, style: "short" | "full" = "short"): string {
  switch (value.kind) {
    case "money":
      return formatMoney(new D(value.amount), value.currency, style);
    case "percent":
      return `${trim(new D(value.value)).replace("-", "−")}%`;
    case "months": {
      const t = trim(new D(value.value), 1).replace("-", "−");
      return `${t} ${t === "1" ? "month" : "months"}`;
    }
    case "multiple":
      return `${trim(new D(value.value))}x`;
    case "number":
      return group(new D(value.value), "INR").replace(/^/, new D(value.value).lt(0) ? "−" : "");
    case "date":
      return formatDate(value.value);
    case "status":
      return value.text;
  }
}

const WORDS: Record<string, string> = {
  k: "1000", thousand: "1000",
  l: "100000", lac: "100000", lacs: "100000", lakh: "100000", lakhs: "100000",
  m: "1000000", mn: "1000000", million: "1000000",
  cr: "10000000", crore: "10000000", crores: "10000000",
  b: "1000000000", bn: "1000000000", billion: "1000000000",
};

/** Reads what people type: "60 lakh", "₹2.5 cr", "1,20,000", "$1.2M". Null when unclear. */
export function parseAmount(text: string): string | null {
  const m = /^([-+−]?)\s*[₹$]?\s*([\d,]*\.?\d+|[\d,]+)\s*([a-z]*)\.?$/i.exec(text.trim().replace(/^(rs\.?|inr|usd)\s*/i, ""));
  if (!m) return null;
  const digits = m[2]!.replace(/,/g, "");
  if (!/^\d*\.?\d+$/.test(digits)) return null;
  const word = m[3]!.toLowerCase();
  const scale = word ? WORDS[word] : "1";
  if (!scale) return null;
  const v = new D(digits.startsWith(".") ? `0${digits}` : digits).times(scale);
  return (m[1] === "-" || m[1] === "−" ? v.negated() : v).toFixed();
}
