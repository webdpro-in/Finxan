import { Decimal } from "decimal.js";
import { EngineError, type Currency, type MoneyInput, type NumInput, type Value } from "./types";

/** Private Decimal constructor so nobody else's settings can change our rounding. */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -30, toExpPos: 60 });
export type Dec = InstanceType<typeof D>;

const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/** Parses a decimal string strictly. Blank means missing, not zero. */
export function dec(raw: string | undefined | null, label: string): Dec {
  if (raw === undefined || raw === null || raw.trim() === "") {
    throw new EngineError("missing", `Add ${label} to see this`);
  }
  const text = raw.trim();
  if (!PLAIN_NUMBER.test(text)) throw new EngineError("invalid", `${label} is not a number`);
  return new D(text);
}

export function num(input: NumInput | undefined, label: string): Dec {
  return dec(input?.value, label);
}

export function amount(input: MoneyInput | undefined, label: string, currency: Currency): Dec {
  if (!input) throw new EngineError("missing", `Add ${label} to see this`);
  sameCurrency(currency, input.currency, label);
  return dec(input.amount, label);
}

export function nonNegative(value: Dec, label: string): Dec {
  if (value.isNegative() && !value.isZero()) throw new EngineError("invalid", `${label} cannot be negative`);
  return value;
}

export function sameCurrency(a: Currency, b: Currency, label = "Amount"): void {
  if (a !== b) {
    throw new EngineError("currency", `${label} is in ${b} but this workspace uses ${a}. Add an exchange rate and date first`);
  }
}

export interface FxRate {
  from: Currency;
  to: Currency;
  /** Units of `to` for one unit of `from`. */
  rate: string;
  date: string;
}

/** The only way to change currency. The rate and its date are always part of the call. */
export function convert(value: Dec, from: Currency, to: Currency, fx: FxRate | undefined): Dec {
  if (from === to) return value;
  if (!fx || !fx.rate || !fx.date) throw new EngineError("currency", `Add a ${from} to ${to} rate and its date`);
  if (fx.from !== from || fx.to !== to) throw new EngineError("currency", `The saved rate is ${fx.from} to ${fx.to}, not ${from} to ${to}`);
  const rate = dec(fx.rate, "exchange rate");
  if (rate.lte(0)) throw new EngineError("invalid", "Exchange rate must be above zero");
  return value.times(rate);
}

export const money = (value: Dec, currency: Currency): Value => ({ kind: "money", amount: value.toFixed(), currency });
export const percent = (value: Dec): Value => ({ kind: "percent", value: value.toFixed() });
export const months = (value: Dec): Value => ({ kind: "months", value: value.toFixed() });
export const multiple = (value: Dec): Value => ({ kind: "multiple", value: value.toFixed() });
export const number = (value: Dec): Value => ({ kind: "number", value: value.toFixed() });
export const date = (value: string): Value => ({ kind: "date", value });

/** Numeric content of a value, or null when it is a status or a date. */
export function numeric(value: Value): Dec | null {
  switch (value.kind) {
    case "money":
      return new D(value.amount);
    case "percent":
    case "months":
    case "multiple":
    case "number":
      return new D(value.value);
    default:
      return null;
  }
}
