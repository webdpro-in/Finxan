import { D, dec, type FxRate } from "./money";
import { EngineError, type Currency } from "./types";

/** Every currency in everyday use, by its ISO 4217 code. */
const CODES = [
  "USD", "EUR", "GBP", "INR", "JPY", "CNY", "AUD", "CAD", "CHF", "SGD", "AED", "BRL",
  "AFN", "ALL", "AMD", "ANG", "AOA", "ARS", "AWG", "AZN", "BAM", "BBD", "BDT", "BGN", "BHD", "BIF", "BMD", "BND", "BOB", "BSD", "BTN", "BWP", "BYN", "BZD",
  "CDF", "CLP", "COP", "CRC", "CUP", "CVE", "CZK", "DJF", "DKK", "DOP", "DZD", "EGP", "ERN", "ETB", "FJD", "FKP", "GEL", "GHS", "GIP", "GMD", "GNF", "GTQ", "GYD",
  "HKD", "HNL", "HTG", "HUF", "IDR", "ILS", "IQD", "IRR", "ISK", "JMD", "JOD", "KES", "KGS", "KHR", "KMF", "KPW", "KRW", "KWD", "KYD", "KZT", "LAK", "LBP", "LKR", "LRD", "LSL", "LYD",
  "MAD", "MDL", "MGA", "MKD", "MMK", "MNT", "MOP", "MRU", "MUR", "MVR", "MWK", "MXN", "MYR", "MZN", "NAD", "NGN", "NIO", "NOK", "NPR", "NZD", "OMR", "PAB", "PEN", "PGK", "PHP", "PKR", "PLN", "PYG",
  "QAR", "RON", "RSD", "RUB", "RWF", "SAR", "SBD", "SCR", "SDG", "SEK", "SHP", "SLE", "SOS", "SRD", "SSP", "STN", "SYP", "SZL", "THB", "TJS", "TMT", "TND", "TOP", "TRY", "TTD", "TWD", "TZS",
  "UAH", "UGX", "UYU", "UZS", "VES", "VND", "VUV", "WST", "XAF", "XCD", "XOF", "XPF", "YER", "ZAR", "ZMW",
] as const;
export const CURRENCIES: readonly Currency[] = CODES;
/** Shown first in every list. */
export const COMMON_CURRENCIES: readonly Currency[] = CODES.slice(0, 12);
export const isCurrency = (code: unknown): code is Currency => typeof code === "string" && (CODES as readonly string[]).includes(code);

const names = new Intl.DisplayNames(["en"], { type: "currency" });
export const currencyName = (c: Currency): string => names.of(c) ?? c;

const SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", INR: "₹", JPY: "¥", CNY: "CN¥", KRW: "₩", AUD: "A$", CAD: "C$", NZD: "NZ$", SGD: "S$", HKD: "HK$", TWD: "NT$", BRL: "R$", MXN: "MX$",
  ILS: "₪", VND: "₫", NGN: "₦", PHP: "₱", TRY: "₺", UAH: "₴", THB: "฿", GHS: "GH₵", KZT: "₸", GEL: "₾", RUB: "₽", PLN: "zł",
};
/** "$" is always the US dollar. Other dollars carry their country, and currencies without a clear sign use their code. */
export const currencySymbol = (c: Currency): string => SYMBOLS[c] ?? `${c}\u00a0`;

const WHOLE = new Set("BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF".split(" ")), THREE = new Set("BHD IQD JOD KWD LYD OMR TND".split(" "));
/** Decimal places the currency is written with. */
export const currencyPlaces = (c: Currency): number => (WHOLE.has(c) ? 0 : THREE.has(c) ? 3 : 2);

/** Every currency a piece of text could be naming. Empty when it names none. */
export function currenciesIn(text: string): Currency[] {
  const t = text.toUpperCase(), code = CODES.filter((c) => new RegExp(`(^|[^A-Z])${c}([^A-Z]|$)`).test(t));
  if (code.length) return code;
  if (/(^|[^A-Z])RS\.?([^A-Z]|$)/.test(t)) return ["INR", "PKR", "LKR", "NPR", "MUR"];
  const signed = Object.entries(SYMBOLS).filter(([, s]) => s !== "$" && s !== "¥" && text.includes(s)).map(([c]) => c as Currency);
  if (signed.length) return signed;
  if (text.includes("$")) return CODES.filter((c) => /D$/.test(c) || ["ARS", "CLP", "COP", "CUP", "DOP", "MXN", "UYU", "BRL"].includes(c));
  return /[¥￥]/.test(text) ? ["JPY", "CNY"] : [];
}

/** How big everyday amounts are beside US dollars, in round steps. It only sizes sliders and invented sample numbers.
    It is not an exchange rate and is never used to convert anyone's money. */
const SIZE: Record<string, number> = {};
const size = (n: number, codes: string) => codes.split(" ").forEach((c) => { SIZE[c] = n; });
size(10, "CNY HKD TWD MXN ZAR SEK NOK DKK CZK TRY UAH THB EGP GHS MAD PHP BOB GTQ HNL MDL MOP SZL NAD LSL BWP ZMW UYU NIO SRD TTD ERN MVR");
size(100, "JPY RUB HUF PKR BDT LKR NPR BTN KES ISK DZD AFN ALL RSD JMD MUR ETB DOP HTG KGS MKD CVE GMD MZN LRD VUV XPF YER SCR");
size(1000, "KRW ARS CLP COP NGN KZT AMD CRC XAF XOF RWF MWK DJF KMF IQD AOA SDG MNT MMK SOS SSP BIF TZS UGX CDF KPW");
size(10000, "IDR VND KHR GNF LAK LBP MGA PYG UZS SYP IRR");
export const currencySize = (c: Currency): number => SIZE[c] ?? 1;

const PLAN_MONEY = new Set(["raise", "preMoney", "hireCost", "exitValue", "purchase", "newLoan"]);
const NUMBER = /^-?\d+(\.\d+)?$/;
/** Changes every amount in `from`, wherever it sits, and every money setting in a plan. */
function eachAmount(x: unknown, from: Currency, to: Currency, change: (v: string) => string): unknown {
  if (Array.isArray(x)) return x.map((v) => eachAmount(v, from, to, change));
  if (!x || typeof x !== "object") return x;
  const o = x as Record<string, unknown>;
  if (typeof o.amount === "string" && typeof o.currency === "string") return o.currency === from ? { ...o, amount: NUMBER.test(o.amount) ? change(o.amount) : o.amount, currency: to } : o;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, PLAN_MONEY.has(k) && typeof v === "string" ? (NUMBER.test(v) ? change(v) : v) : eachAmount(v, from, to, change)]));
}

/** Invented sample numbers, written in rupees, at a size that looks natural in another currency. */
export function sampleIn<T>(sample: T, to: Currency): T {
  return to === "INR" ? sample : (eachAmount(sample, "INR", to, (v) => new D(v).div(20).times(currencySize(to)).toFixed()) as T);
}

interface Movable { currency: Currency; role: string; data: unknown }
interface Held { invested: { currency: Currency }; valuation: { currency: Currency }; proceeds?: { currency: Currency }; fx?: FxRate }
/**
 * Moves a whole workspace to another currency.
 * With a rate, amounts are converted at that rate, and an investor's holdings keep their own currency and use the rate.
 * Without one, the numbers stay as they are and only the currency changes, for when it was set wrongly.
 */
export function changeCurrency<W extends Movable>(w: W, to: Currency, fx?: { rate: string; date: string }): W {
  const from = w.currency;
  if (from === to) return w;
  if (fx && (!fx.date || dec(fx.rate, "exchange rate").lte(0))) throw new EngineError("invalid", "Exchange rate must be above zero and have a date");
  const places = currencyPlaces(to), change = (v: string) => (fx ? new D(v).times(fx.rate).toDecimalPlaces(places).toFixed() : v);
  if (w.role !== "investor") return { ...(eachAmount(w, from, to, change) as W), currency: to };
  const data = w.data as { holdings: Held[] };
  const move = (h: Held): Held => {
    const own = h.invested.currency, { fx: old, ...rest } = h;
    if (own === to) return rest;
    if (own === from) return fx ? { ...rest, fx: { from, to, rate: fx.rate, date: fx.date } } : (eachAmount(rest, from, to, (v) => v) as Held);
    // A third currency goes through the old one. Without both rates finxan asks for the missing one.
    return { ...rest, fx: { from: own, to, rate: fx && old?.rate ? new D(old.rate).times(fx.rate).toSignificantDigits(12).toFixed() : "", date: fx?.date ?? old?.date ?? "" } };
  };
  return { ...w, currency: to, data: { ...data, holdings: data.holdings.map(move) } };
}
export type CurrencyCode = (typeof CODES)[number];
