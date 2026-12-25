import { Decimal } from "decimal.js";
import { calc, f, ref, status } from "./calc";
import { yearsBetween } from "./dates";
import { D, money, multiple, percent, type Dec } from "./money";
import { EngineError, type Calc, type Currency, type InputRef, type Value } from "./types";

export interface Flow { date: string; amount: string }

export function moic(invested: Dec, value: Dec, currency: Currency, assumptions: string[] = []): Calc {
  return calc("moic", "MOIC", "Total value ÷ total invested", () => {
    if (invested.lte(0)) throw new EngineError("missing", "Add an investment to see this");
    const v = multiple(value.div(invested));
    return {
      value: v,
      working: `${f(money(value, currency))} ÷ ${f(money(invested, currency))} = ${f(v)}`,
      inputs: [ref("Total value", money(value, currency)), ref("Total invested", money(invested, currency))],
      assumptions: ["MOIC ignores time. A 3x in two years and in ten years look the same.", ...assumptions],
    };
  });
}

/** Rates need far fewer digits than money; 20 keeps sliders fast and is still exact to the last digit shown. */
const R = Decimal.clone({ precision: 20 });

/** Yearly rate that makes the flows net to zero. Null when no rate does. */
export function solveIrr(flows: { t: Dec; amount: Dec }[]): Dec | null {
  if (!flows.some((x) => x.amount.gt(0)) || !flows.some((x) => x.amount.lt(0))) return null;
  // Scale by the largest amount so any size of number stays in range. The rate does not change.
  const max = flows.reduce((m, x) => D.max(m, x.amount.abs()), new D(0));
  const fs = flows.map((x) => ({ t: new R(x.t.toFixed(15)), a: new R(x.amount.div(max).toFixed(30)) }));

  // Step 1: find roughly where the root is. Plain numbers are only a starting guess here.
  // With g = ln(1 + rate), NPV(g) = sum of a * e^(-g*t).
  const rough = fs.map((x) => [x.a.toNumber(), x.t.toNumber()] as const);
  const npv = (g: number) => rough.reduce((sum, [a, t]) => sum + a * Math.exp(-g * t), 0);
  let lo = -1, hi = 1;
  for (let i = 0; npv(lo) > 0 === npv(hi) > 0; i++) {
    if (i > 8) return null;
    lo *= 1.8;
    hi *= 1.8;
  }
  const left = npv(lo) > 0;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0 === left) lo = mid;
    else hi = mid;
  }

  // Step 2: Newton steps in decimal. Each one roughly doubles the number of correct digits.
  let g = new R((lo + hi) / 2);
  for (let i = 0; i < 3; i++) {
    let v = new R(0), slope = new R(0);
    for (const x of fs) {
      const term = x.a.times(g.times(x.t).negated().exp());
      v = v.plus(term);
      slope = slope.minus(term.times(x.t));
    }
    if (slope.isZero()) break;
    const step = v.div(slope);
    g = g.minus(step);
    if (step.abs().lt("1e-14")) break;
  }
  return new D(g.exp().minus(1).toFixed(12));
}

export function irr(flows: Flow[], currency: Currency, assumptions: string[] = []): Calc {
  return calc("irr", "IRR", "The yearly rate at which all money in and out nets to zero: Σ amount ÷ (1 + IRR)^years = 0", () => {
    if (!flows.length) throw new EngineError("missing", "Add an investment to see this");
    const sorted = [...flows].sort((a, b) => a.date.localeCompare(b.date));
    const t0 = sorted[0]!.date;
    const inputs: InputRef[] = sorted.map((x) => ref(`${new D(x.amount).lt(0) ? "Paid in" : "Value or money back"} on ${f({ kind: "date", value: x.date })}`, money(new D(x.amount), currency)));
    const notes = ["Years are whole years plus leftover days ÷ 365.", ...assumptions];
    const timed = sorted.map((x) => ({ t: yearsBetween(t0, x.date), amount: new D(x.amount) }));
    const span = timed[timed.length - 1]!.t;
    if (!timed.some((x) => x.amount.gt(0))) return { value: percent(new D(-100)), working: "Nothing came back, so the whole investment is lost.", inputs, assumptions: notes };
    if (span.lt("0.25")) return { value: status("too-early", "Too early to say"), working: "Yearly returns mislead when money has been invested for under three months.", inputs, assumptions: notes };
    const r = solveIrr(timed);
    if (!r) throw new EngineError("invalid", "No single yearly rate fits these amounts");
    const v: Value = percent(r.times(100));
    return { value: v, working: `The amounts net to zero at ${f(v)} a year`, inputs, assumptions: notes };
  });
}
