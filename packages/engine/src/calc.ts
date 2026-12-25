import { formatValue } from "./format";
import { EngineError, type Calc, type InputRef, type MoneyInput, type NumInput, type Source, type Value } from "./types";

export const f = (v: Value): string => formatValue(v, "short");

export const ref = (label: string, value: Value, source: Source = "calculated"): InputRef => ({ label, value, source });
export const moneyRef = (label: string, m: MoneyInput): InputRef =>
  ref(label, { kind: "money", amount: m.amount, currency: m.currency }, m.source);
export const percentRef = (label: string, n: NumInput): InputRef => ref(label, { kind: "percent", value: n.value }, n.source);
export const numberRef = (label: string, n: NumInput): InputRef => ref(label, { kind: "number", value: n.value }, n.source);

export const status = (code: Extract<Value, { kind: "status" }>["code"], text: string): Value => ({ kind: "status", code, text });

/** Runs a calculation. Missing or unusable inputs become a readable status, never NaN or a crash. */
export function calc(id: string, label: string, formula: string, run: () => Omit<Calc, "id" | "label" | "formula"> & { formula?: string }): Calc {
  try {
    return { id, label, formula, ...run() };
  } catch (e) {
    if (!(e instanceof EngineError)) throw e;
    return { id, label, formula, value: status(e.code === "missing" ? "missing" : "invalid", e.message), working: e.message, inputs: [], assumptions: [] };
  }
}
