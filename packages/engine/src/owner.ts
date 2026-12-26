import { breakEvenUnits, emi, marginPct, totalInterest, unitsToKeepProfit } from "./business";
import { calc, f, moneyRef, numberRef, ref } from "./calc";
import { cashResult, type CashEvent, type CashMonth, type CashPlan } from "./cash";
import { monthIndex } from "./dates";
import { isPositive } from "./founder";
import { D, amount, money, nonNegative, num, percent, type Dec } from "./money";
import { EngineError, type Calc, type Currency, type MoneyInput, type NumInput } from "./types";

export interface Loan {
  id: string;
  name: string;
  balance: MoneyInput;
  ratePct: NumInput;
  emi: MoneyInput;
  monthsLeft: NumInput;
  nextDue: string;
}
export interface Bill {
  id: string;
  party: string;
  amount: MoneyInput;
  due: string;
}
export interface OwnerData {
  asOf: string;
  cash: MoneyInput;
  price: MoneyInput;
  units: NumInput;
  unitCost: MoneyInput;
  fixedCosts: MoneyInput;
  /** Cash the owner never wants to go below. */
  safety: MoneyInput;
  loans: Loan[];
  receivables: Bill[];
  payables: Bill[];
}
export interface OwnerScenario {
  pricePct: string;
  volumePct: string;
  costPct: string;
  purchase: string;
  newLoan: string;
  loanRatePct: string;
  loanMonths: string;
  hireCost: string;
}
export interface OwnerSide {
  revenue: Calc;
  expenses: Calc;
  profit: Calc;
  margin: Calc;
  months: CashMonth[];
  lowest: Calc;
  breakEven: Calc;
}
export interface OwnerResult {
  today: OwnerSide;
  plan: OwnerSide;
  cash: Calc;
  /** Lowest cash in the plan minus the safety level. */
  cushion: Calc;
  newEmi: Calc | null;
  newInterest: Calc | null;
  unitsToKeep: Calc;
  events: CashEvent[];
}

export const NO_CHANGE: OwnerScenario = { pricePct: "0", volumePct: "0", costPct: "0", purchase: "0", newLoan: "0", loanRatePct: "12", loanMonths: "24", hireCost: "0" };

export function ownerModel(data: OwnerData, s: OwnerScenario, currency: Currency): OwnerResult {
  const m = (amt: string): MoneyInput => ({ amount: amt, currency, source: "assumed" });
  const hasLoan = isPositive(s.newLoan);
  const rate: NumInput = { value: s.loanRatePct, source: "assumed" };
  const term: NumInput = { value: s.loanMonths, source: "assumed" };
  const newEmi = hasLoan ? emi(m(s.newLoan), rate, term, currency) : null;

  const standing: CashEvent[] = [
    ...data.loans.map((l): CashEvent => ({ month: 1, label: `${l.name} payment`, kind: "loan", monthlyCost: l.emi, untilMonth: Math.max(0, +l.monthsLeft.value || 0) })),
    ...data.receivables.map((b): CashEvent => ({ month: monthIndex(data.asOf, b.due), label: `Payment from ${b.party}`, kind: "receipt", once: b.amount })),
    ...data.payables.map((b): CashEvent => ({ month: monthIndex(data.asOf, b.due), label: `Bill from ${b.party}`, kind: "bill", once: { ...b.amount, amount: negate(b.amount.amount) } })),
  ];
  const decision: CashEvent[] = [];
  if (isPositive(s.purchase)) decision.push({ month: 1, label: "One-time purchase", kind: "purchase", once: m(negate(s.purchase)) });
  if (isPositive(s.hireCost)) decision.push({ month: 1, label: "New hire", kind: "hire", monthlyCost: m(s.hireCost) });
  if (hasLoan) {
    decision.push({ month: 1, label: "New loan", kind: "loan", once: m(s.newLoan) });
    if (newEmi?.value.kind === "money") decision.push({ month: 1, label: "New loan payment", kind: "loan", monthlyCost: { amount: newEmi.value.amount, currency, source: "calculated" }, untilMonth: +s.loanMonths });
  }

  const today = side(data, NO_CHANGE, currency, standing, false);
  const plan = side(data, s, currency, [...standing, ...decision], true);

  const cushion = calc("cushion", "Room above your safety level", "Lowest cash in the next 12 months − your safety level", () => {
    if (plan.lowest.value.kind !== "money") throw new EngineError("missing", f(plan.lowest.value));
    const low = new D(plan.lowest.value.amount);
    const safe = amount(data.safety, "safety level", currency);
    const v = money(low.minus(safe), currency);
    return {
      value: v,
      working: `${f(money(low, currency))} − ${f(money(safe, currency))} = ${f(v)}`,
      inputs: [ref("Lowest cash in the next 12 months", plan.lowest.value), moneyRef("Safety level", data.safety)],
      assumptions: ["This checks cash only. It does not judge whether the spending is worth it."],
    };
  });

  return {
    today,
    plan,
    cash: calc("cash", "Cash", "Cash you have today", () => {
      const v = money(amount(data.cash, "cash", currency), currency);
      return { value: v, working: f(v), inputs: [moneyRef("Cash", data.cash)], assumptions: [] };
    }),
    cushion,
    newEmi,
    newInterest: hasLoan ? totalInterest(m(s.newLoan), rate, term, currency) : null,
    unitsToKeep: unitsToKeepProfit(data.price, m(scale(data.price.amount, s.pricePct)), data.unitCost, data.units, currency),
    events: [...standing, ...decision],
  };
}

function side(d: OwnerData, s: OwnerScenario, currency: Currency, events: CashEvent[], changed: boolean): OwnerSide {
  const src = (pct: string) => (changed && isNonZero(pct) ? ("assumed" as const) : undefined);
  const price: MoneyInput = { ...d.price, amount: scale(d.price.amount, s.pricePct), source: src(s.pricePct) ?? d.price.source };
  const units: NumInput = { value: scale(d.units.value, s.volumePct), source: src(s.volumePct) ?? d.units.source };
  const unitCost: MoneyInput = { ...d.unitCost, amount: scale(d.unitCost.amount, s.costPct), source: src(s.costPct) ?? d.unitCost.source };
  const fixed: MoneyInput = { ...d.fixedCosts, amount: scale(d.fixedCosts.amount, s.costPct), source: src(s.costPct) ?? d.fixedCosts.source };

  const parts = () => {
    const p = nonNegative(amount(price, "price", currency), "Price");
    const u = nonNegative(num(units, "sales a month"), "Sales a month");
    const vc = nonNegative(amount(unitCost, "cost per unit", currency), "Cost per unit");
    const fc = nonNegative(amount(fixed, "fixed costs", currency), "Fixed costs");
    const hire = isPositive(s.hireCost) ? new D(s.hireCost) : new D(0);
    const interestOf = (bal: Dec, rate: Dec) => bal.times(rate).div(1200);
    let interest = d.loans.reduce((t, l) => (+l.monthsLeft.value > 0 ? t.plus(interestOf(amount(l.balance, `${l.name} balance`, currency), num(l.ratePct, `${l.name} rate`))) : t), new D(0));
    if (isPositive(s.newLoan)) interest = interest.plus(interestOf(new D(s.newLoan), num({ value: s.loanRatePct, source: "assumed" }, "interest rate")));
    const revenue = p.times(u);
    const variable = vc.times(u);
    const expenses = variable.plus(fc).plus(hire).plus(interest);
    return { p, u, vc, fc, hire, interest, revenue, variable, expenses, profit: revenue.minus(expenses) };
  };

  const $ = (v: Dec) => money(v, currency);
  const revenue = calc("revenue", "Revenue", "Price × sales a month", () => {
    const x = parts();
    return { value: $(x.revenue), working: `${f($(x.p))} × ${f({ kind: "number", value: x.u.toFixed() })} = ${f($(x.revenue))}`, inputs: [moneyRef("Price", price), numberRef("Sales a month", units)], assumptions: ["Uses one average price for everything you sell."] };
  });
  const expenses = calc("expenses", "Expenses", "Cost of goods + fixed costs + new hire + loan interest", () => {
    const x = parts();
    return {
      value: $(x.expenses),
      working: `${f($(x.variable))} + ${f($(x.fc))} + ${f($(x.hire))} + ${f($(x.interest))} = ${f($(x.expenses))}`,
      inputs: [moneyRef("Cost per unit", unitCost), numberRef("Sales a month", units), moneyRef("Fixed costs", fixed), ref("New hire", $(x.hire), "assumed"), ref("Loan interest this month", $(x.interest))],
      assumptions: ["Only the interest part of a loan payment is an expense. The rest repays the loan and affects cash, not profit."],
    };
  });
  const profit = calc("profit", "Net profit", "Revenue − expenses", () => {
    const x = parts();
    return { value: $(x.profit), working: `${f($(x.revenue))} − ${f($(x.expenses))} = ${f($(x.profit))}`, inputs: [ref("Revenue", $(x.revenue)), ref("Expenses", $(x.expenses))], assumptions: ["Before income tax and depreciation."] };
  });
  const margin = calc("margin", "Profit margin", "Net profit ÷ revenue", () => {
    const x = parts();
    const v = percent(marginPct(x.profit, x.revenue));
    return { value: v, working: `${f($(x.profit))} ÷ ${f($(x.revenue))} = ${f(v)}`, inputs: [ref("Net profit", $(x.profit)), ref("Revenue", $(x.revenue))], assumptions: [] };
  });

  let months: CashMonth[] = [];
  const lowest = calc("lowest-cash", "Lowest cash in the next 12 months", "Smallest month-end balance: opening cash + money in − money out", () => {
    const x = parts();
    const mi = (amt: Dec): MoneyInput => ({ amount: amt.toFixed(), currency, source: "calculated" });
    const plan: CashPlan = { asOf: d.asOf, currency, cash: d.cash, revenue: mi(x.revenue), expenses: mi(x.variable.plus(x.fc)), growthPct: { value: "0", source: "assumed" }, events };
    months = cashResult(plan).months.slice(0, 12);
    if (!months.length) amount(d.cash, "cash", currency);
    const low = months.reduce((a, b) => (new D(b.closing).lt(a.closing) ? b : a));
    const v = $(new D(low.closing));
    return {
      value: v,
      working: `Cash is lowest at the end of month ${low.month}: ${f($(new D(low.opening)))} + ${f($(new D(low.moneyIn)))} − ${f($(new D(low.moneyOut)))} = ${f(v)}`,
      inputs: [moneyRef("Cash today", d.cash), ref("Revenue a month", $(x.revenue)), ref("Running costs a month", $(x.variable.plus(x.fc))), ...events.map((e) => moneyRef(`${e.label} (month ${e.month}${e.once ? "" : ", monthly"})`, (e.once ?? e.monthlyCost)!))],
      assumptions: ["Customers pay you in the month you sell.", "Listed bills and payments due are on top of your monthly numbers.", "Overdue items are paid in month 1."],
    };
  });

  const fixedPlus: MoneyInput = isPositive(s.hireCost) && /^\d/.test(fixed.amount) ? { ...fixed, amount: new D(fixed.amount).plus(s.hireCost).toFixed() } : fixed;
  return { revenue, expenses, profit, margin, months, lowest, breakEven: breakEvenUnits(fixedPlus, price, unitCost, currency) };
}

const isNonZero = (v: string) => !/^[+-]?0*(\.0*)?$/.test(v.trim());
const negate = (v: string) => (/^[+-]?\d+(\.\d+)?$/.test(v.trim()) ? new D(v).negated().toFixed() : v);
function scale(v: string, pct: string): string {
  const ok = /^[+-]?\d+(\.\d+)?$/;
  if (!ok.test(v.trim()) || !ok.test(pct.trim())) return v;
  return new D(v).times(new D(pct).div(100).plus(1)).toFixed();
}
