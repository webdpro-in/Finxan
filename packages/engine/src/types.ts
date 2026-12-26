/** Every number the app shows is a `Calc`: a value plus how it was reached. */
export type Currency = import("./currency").CurrencyCode;

/** Where an input came from. "Calculated" marks a value the engine derived earlier. */
export type Source = "connected" | "imported" | "entered" | "assumed" | "calculated";

export interface MoneyInput {
  /** Decimal string in major units, e.g. "6000000". Never a float. */
  amount: string;
  currency: Currency;
  source: Source;
  asOf?: string;
}
export interface NumInput {
  value: string;
  source: Source;
}

export type StatusCode =
  | "not-burning"
  | "never-runs-out"
  | "beyond-horizon"
  | "missing"
  | "invalid"
  | "too-early"
  | "none";

export type Value =
  | { kind: "money"; amount: string; currency: Currency }
  | { kind: "percent"; value: string }
  | { kind: "months"; value: string }
  | { kind: "multiple"; value: string }
  | { kind: "number"; value: string }
  | { kind: "date"; value: string }
  | { kind: "status"; code: StatusCode; text: string };

export interface InputRef {
  label: string;
  value: Value;
  source: Source;
}

export interface Calc {
  id: string;
  label: string;
  value: Value;
  /** The formula in words. */
  formula: string;
  /** The same formula with the numbers filled in. */
  working: string;
  inputs: InputRef[];
  assumptions: string[];
}

export class EngineError extends Error {
  constructor(
    readonly code: "missing" | "invalid" | "currency",
    message: string,
  ) {
    super(message);
    this.name = "EngineError";
  }
}
