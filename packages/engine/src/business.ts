import { calc, f, moneyRef, numberRef, percentRef, ref } from "./calc";
import { D, amount, money, nonNegative, num, number, type Dec } from "./money";
import { EngineError, type Calc, type Currency, type MoneyInput, type NumInput } from "./types";

export function breakEvenUnits(fixed: MoneyInput, price: MoneyInput, variable: MoneyInput, currency: Currency): Calc {
  return calc("break-even", "Break-even sales", "Fixed costs ÷ (price − cost per unit), rounded up", () => {
    const fc = nonNegative(amount(fixed, "fixed costs", currency), "Fixed costs");
    const p = nonNegative(amount(price, "price", currency), "Price");
    const v = nonNegative(amount(variable, "cost per unit", currency), "Cost per unit");
    const contribution = p.minus(v);
    if (contribution.lte(0)) throw new EngineError("invalid", "Each sale costs as much as it earns, so more sales cannot cover fixed costs");
    const units = number(fc.div(contribution).ceil());
    return {
      value: units,
      working: `${f(money(fc, currency))} ÷ (${f(money(p, currency))} − ${f(money(v, currency))}) = ${f(units)} a month`,
      inputs: [moneyRef("Fixed costs per month", fixed), moneyRef("Price", price), moneyRef("Cost per unit", variable)],
      assumptions: ["Every unit sells at the same price and costs the same to supply."],
    };
  });
}

/** Unrounded instalment for a reducing-balance loan. */
function instalment(p: Dec, annualPct: Dec, n: number): Dec {
  const r = annualPct.div(1200);
  if (r.isZero()) return p.div(n);
  const g = r.plus(1).pow(n);
  return p.times(r).times(g).div(g.minus(1));
}

function loanTerms(principal: MoneyInput, ratePct: NumInput, term: NumInput, currency: Currency) {
  const p = nonNegative(amount(principal, "loan amount", currency), "Loan amount");
  const rate = nonNegative(num(ratePct, "interest rate"), "Interest rate");
  const n = num(term, "loan length");
  if (!n.isInteger() || n.lt(1) || n.gt(600)) throw new EngineError("invalid", "Loan length must be 1 to 600 whole months");
  return { p, rate, n: n.toNumber() };
}

export function emi(principal: MoneyInput, ratePct: NumInput, term: NumInput, currency: Currency): Calc {
  return calc("emi", "Monthly loan payment", "P × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1), where r is the yearly rate ÷ 12", () => {
    const { p, rate, n } = loanTerms(principal, ratePct, term, currency);
    const v = money(instalment(p, rate, n).toDecimalPlaces(2), currency);
    return {
      value: v,
      working: `P = ${f(money(p, currency))}, r = ${rate.toFixed()}% ÷ 12, n = ${n} → ${formatFull(v)} a month`,
      inputs: [moneyRef("Loan amount", principal), percentRef("Interest rate per year", ratePct), numberRef("Months", term)],
      assumptions: ["Fixed rate, monthly reducing balance, paid at the end of each month.", "Processing fees, insurance and prepayment are not included."],
    };
  });
}
const formatFull = (v: Calc["value"]) => (v.kind === "money" ? `${v.currency} ${new D(v.amount).toFixed(2)}` : "");

export interface LoanMonth { month: number; payment: string; interest: string; principal: string; balance: string }

/** Rounded to paise or cents like a bank statement. The last payment clears the rounding difference. */
export function loanSchedule(principal: MoneyInput, ratePct: NumInput, term: NumInput, currency: Currency): LoanMonth[] {
  const { p, rate, n } = loanTerms(principal, ratePct, term, currency);
  const pay = instalment(p, rate, n).toDecimalPlaces(2);
  let balance = p;
  return Array.from({ length: n }, (_, i) => {
    const interest = balance.times(rate).div(1200).toDecimalPlaces(2);
    const principalPart = i === n - 1 ? balance : D.min(pay.minus(interest), balance);
    balance = balance.minus(principalPart);
    return { month: i + 1, payment: principalPart.plus(interest).toFixed(), interest: interest.toFixed(), principal: principalPart.toFixed(), balance: balance.toFixed() };
  });
}

export function totalInterest(principal: MoneyInput, ratePct: NumInput, term: NumInput, currency: Currency): Calc {
  return calc("total-interest", "Total interest", "Sum of the interest part of every payment", () => {
    const sum = loanSchedule(principal, ratePct, term, currency).reduce((s, m) => s.plus(m.interest), new D(0));
    return {
      value: money(sum, currency),
      working: `Interest over ${term.value} payments = ${f(money(sum, currency))}`,
      inputs: [moneyRef("Loan amount", principal), percentRef("Interest rate per year", ratePct), numberRef("Months", term)],
      assumptions: ["Fixed rate, monthly reducing balance.", "Each month's interest is rounded to two decimals."],
    };
  });
}

/** How many sales keep profit the same after a price change. */
export function unitsToKeepProfit(price: MoneyInput, newPrice: MoneyInput, variable: MoneyInput, units: NumInput, currency: Currency): Calc {
  return calc("units-to-keep", "Sales needed to keep today's profit", "Sales today × (price − cost) ÷ (new price − cost), rounded up", () => {
    const p = nonNegative(amount(price, "price", currency), "Price");
    const np = nonNegative(amount(newPrice, "new price", currency), "New price");
    const v = nonNegative(amount(variable, "cost per unit", currency), "Cost per unit");
    const u = nonNegative(num(units, "units sold"), "Units sold");
    if (np.lte(v)) throw new EngineError("invalid", "At this price each sale loses money");
    if (p.lte(v)) throw new EngineError("invalid", "Today's price does not cover the cost of each sale");
    const out = number(u.times(p.minus(v)).div(np.minus(v)).ceil());
    return {
      value: out,
      working: `${f(number(u))} × ${f(money(p.minus(v), currency))} ÷ ${f(money(np.minus(v), currency))} = ${f(out)}`,
      inputs: [numberRef("Sales a month", units), moneyRef("Price today", price), ref("New price", money(np, currency), newPrice.source), moneyRef("Cost per unit", variable)],
      assumptions: ["Fixed costs do not change with the number of sales."],
    };
  });
}

export function marginPct(profit: Dec, revenue: Dec): Dec {
  if (revenue.isZero()) throw new EngineError("invalid", "No revenue yet, so there is no margin");
  return profit.div(revenue).times(100);
}
