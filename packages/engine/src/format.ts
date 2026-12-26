import { currencyPlaces, currencySymbol, isCurrency } from "./currency";
import { D, type Dec } from "./money";
import type { Currency, Value } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Rounds to `places` and drops trailing zeros. */
export function trim(value: Dec, places = 2): string {
  const s = value.toFixed(places);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** 12,34,567.89 for rupees and 1,234,567.89 for everything else. */
export function group(value: Dec, currency: Currency, places = 2): string {
  const [whole = "0", frac] = value.abs().toFixed(places).split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const head = currency === "INR" ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") : rest.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (head ? `${head},` : "") + last3 + (frac && +frac ? `.${frac}` : "");
}

const LAKH: [string, string][] = [["10000000", " cr"], ["100000", " lakh"]], THOUSAND: [string, string][] = [["1000000000000", "T"], ["1000000000", "B"], ["1000000", "M"], ["1000", "K"]];

export function formatMoney(value: Dec, currency: Currency, style: "short" | "full" = "short"): string {
  const abs = value.abs(), symbol = currencySymbol(currency), places = currencyPlaces(currency), units = currency === "INR" ? LAKH : THOUSAND;
  const sign = value.isNegative() && !value.isZero() ? "−" : "";
  if (style === "full") return sign + symbol + group(abs, currency, places);
  for (const [i, [size, name]] of units.entries()) {
    const scaled = abs.div(size);
    // Move up a unit when the smaller one would round to it: 99.9999 lakh reads "1 cr", not "100 lakh".
    const smaller = units[i + 1]?.[0];
    const rounded = smaller ? abs.div(smaller).toDecimalPlaces(2).times(smaller) : abs;
    if (rounded.gte(size)) {
      const text = trim(scaled);
      return sign + symbol + (scaled.gte(1000) ? group(new D(text), currency) : text) + name;
    }
  }
  return sign + symbol + group(abs, currency, abs.gte(100) ? 0 : places);
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${+d!} ${MONTHS[+m! - 1]} ${y}`;
}
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** For sentences, where "Dec 26" could be read as a day. */
export const formatLongMonth = (iso: string): string => `${LONG[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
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
  t: "1000000000000", tn: "1000000000000", trillion: "1000000000000",
};

/** Turns 1,234.5 or 1.234,5 or 1 234,5 or 1'234.5 into plain digits. Null when the separators don't fit any of them. */
function digitsOf(raw: string): string | null {
  const t = raw.replace(/(\d)[\s'’](?=\d{3}(?!\d))/g, "$1");
  if (/^\d*\.?\d+$/.test(t)) return t;
  if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(t)) return t.replace(/,/g, "");
  if (/^\d+,\d{1,2}$/.test(t)) return t.replace(",", ".");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) && (t.includes(",") || t.split(".").length > 2)) return t.replace(/\./g, "").replace(",", ".");
  return null;
}
/** Reads what people type: "60 lakh", "€2.5M", "1,20,000", "1.234,56", "CHF 500". Null when unclear. */
export function parseAmount(text: string): string | null {
  const code = (s: string) => (isCurrency(s.trim().toUpperCase()) ? "" : s);
  const t = text.trim().replace(/^rs\.?\s*/i, "").replace(/^[a-z]{3}(?![a-z])\s*/i, code).replace(/\s*(?<![a-z])[a-z]{3}$/i, code).trim();
  const m = /^([-+−]?)\s*(?:[a-z]{0,3}[^\p{L}\p{N}\s.,'’+−-]|zł)?\s*([\d.,\s'’]*\d)\s*([a-z]*)\.?\s*[€£₹¥₩₪₫₦₱₺₴฿₸₾₽$]?$/iu.exec(t);
  const digits = m && digitsOf(m[2]!.trim());
  if (!m || !digits) return null;
  const word = m[3]!.toLowerCase();
  const scale = word ? WORDS[word] : "1";
  if (!scale) return null;
  const v = new D(digits.startsWith(".") ? `0${digits}` : digits).times(scale);
  return (m[1] === "-" || m[1] === "−" ? v.negated() : v).toFixed();
}
