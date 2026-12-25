import { calc, f, moneyRef, percentRef, ref, status } from "./calc";
import { addFractionalMonths, addMonths } from "./dates";
import { D, amount, date, money, months, nonNegative, num, type Dec } from "./money";
import type { Calc, Currency, InputRef, MoneyInput, NumInput } from "./types";

/** Ten years. Past this a forecast says nothing useful, so results say "More than 10 years". */
export const HORIZON = 120;

export interface CashEvent {
  /** 1 = the month that starts on the "as of" date. */
  month: number;
  label: string;
  kind: "hire" | "round" | "loan" | "bill" | "receipt" | "purchase";
  /** Money in (positive) or out (negative), once, at the start of the month. */
  once?: MoneyInput;
  /** Extra monthly cost from this month on. */
  monthlyCost?: MoneyInput;
  /** Last month the monthly cost applies, for example the final EMI. */
  untilMonth?: number;
}

export interface CashPlan {
  asOf: string;
  currency: Currency;
  cash: MoneyInput;
  revenue: MoneyInput;
  expenses: MoneyInput;
  /** Revenue growth per month, in percent. */
  growthPct: NumInput;
  events: CashEvent[];
}

export interface CashMonth {
  month: number;
  start: string;
  end: string;
  opening: string;
  moneyIn: string;
  moneyOut: string;
  /** Money out minus revenue. One-off receipts such as a funding round are not counted. */
  netBurn: string;
  closing: string;
}

export function netBurn(revenue: MoneyInput, expenses: MoneyInput, currency: Currency): Calc {
  return calc("net-burn", "Net burn", "Monthly expenses − monthly revenue", () => {
    const r = nonNegative(amount(revenue, "monthly revenue", currency), "Monthly revenue");
    const e = nonNegative(amount(expenses, "monthly expenses", currency), "Monthly expenses");
    const burn = e.minus(r);
    return {
      value: burn.gt(0) ? money(burn, currency) : status("not-burning", "Not burning cash"),
      working: `${f(money(e, currency))} − ${f(money(r, currency))} = ${f(money(burn, currency))}`,
      inputs: [moneyRef("Monthly expenses", expenses), moneyRef("Monthly revenue", revenue)],
      assumptions: burn.gt(0) ? [] : ["Revenue covers all expenses, so cash is not falling."],
    };
  });
}

/** The basic definition: cash divided by a constant net burn. */
export function runway(cash: MoneyInput, burn: MoneyInput, currency: Currency): Calc {
  return calc("runway", "Runway", "Cash ÷ net burn per month", () => {
    const c = amount(cash, "cash", currency);
    const b = amount(burn, "net burn", currency);
    const inputs = [moneyRef("Cash", cash), moneyRef("Net burn", burn)];
    if (b.lte(0)) return { value: status("not-burning", "Not burning cash"), working: "Net burn is zero or negative, so cash is not falling.", inputs, assumptions: [] };
    const v = months(c.lte(0) ? new D(0) : c.div(b));
    return { value: v, working: `${f(money(c, currency))} ÷ ${f(money(b, currency))} = ${f(v)}`, inputs, assumptions: ["Net burn stays the same every month."] };
  });
}

/** Simulates each month. `count` stops at the horizon. Cash may go below zero so shortfalls stay visible. */
export function forecast(plan: CashPlan, count: number): CashMonth[] {
  const { currency } = plan;
  let cash = amount(plan.cash, "cash", currency);
  let revenue = nonNegative(amount(plan.revenue, "monthly revenue", currency), "Monthly revenue");
  const expenses = nonNegative(amount(plan.expenses, "monthly expenses", currency), "Monthly expenses");
  const growth = num(plan.growthPct, "revenue growth").div(100).plus(1);
  if (growth.lt(0)) nonNegative(growth, "Revenue after growth");
  const events = plan.events.map((e) => ({
    ...e,
    onceD: e.once ? amount(e.once, e.label, currency) : null,
    costD: e.monthlyCost ? amount(e.monthlyCost, e.label, currency) : null,
  }));

  const out: CashMonth[] = [];
  for (let m = 1; m <= Math.min(count, HORIZON); m++) {
    if (m > 1) revenue = revenue.times(growth);
    let moneyIn: Dec = revenue;
    let moneyOut: Dec = expenses;
    for (const e of events) {
      if (e.costD && m >= e.month && (e.untilMonth === undefined || m <= e.untilMonth)) moneyOut = moneyOut.plus(e.costD);
      if (e.onceD && m === e.month) {
        if (e.onceD.gte(0)) moneyIn = moneyIn.plus(e.onceD);
        else moneyOut = moneyOut.minus(e.onceD);
      }
    }
    const opening = cash;
    cash = opening.plus(moneyIn).minus(moneyOut);
    out.push({
      month: m,
      start: addMonths(plan.asOf, m - 1),
      end: addMonths(plan.asOf, m),
      opening: opening.toFixed(),
      moneyIn: moneyIn.toFixed(),
      moneyOut: moneyOut.toFixed(),
      netBurn: moneyOut.minus(revenue).toFixed(),
      closing: cash.toFixed(),
    });
  }
  return out;
}

export interface CashResult {
  months: CashMonth[];
  netBurn: Calc;
  runway: Calc;
  cashOut: Calc;
  /** First month with money in at or above money out, when the plan starts out burning. Null if cash runs out first. */
  turnsPositive: number | null;
}

/** Runway and cash-out date for a full plan. With a flat plan this equals cash ÷ net burn. */
export function cashResult(plan: CashPlan): CashResult {
  let rows: CashMonth[] = [];
  const formula = "Months until cash reaches zero, stepping month by month: opening cash + money in − money out";
  let ranOut: Dec | null = null;

  const inputs = (): InputRef[] => [
    moneyRef("Cash", plan.cash),
    moneyRef("Monthly revenue", plan.revenue),
    moneyRef("Monthly expenses", plan.expenses),
    percentRef("Revenue growth per month", plan.growthPct),
    ...plan.events.flatMap((e) => [
      ...(e.once ? [moneyRef(`${e.label} (month ${e.month}, once)`, e.once)] : []),
      ...(e.monthlyCost ? [moneyRef(`${e.label} (from month ${e.month}, monthly)`, e.monthlyCost)] : []),
    ]),
  ];
  const assumptions = [
    "Growth starts in month 2; month 1 uses today's revenue.",
    "Expenses stay flat apart from the hires and costs listed.",
    "Money raised arrives at the start of its month.",
    "Taxes and payment delays are not modelled.",
  ];

  const runwayCalc = calc("runway", "Runway", formula, () => {
    rows = forecast(plan, HORIZON);
    for (const r of rows) {
      if (new D(r.closing).gt(0)) continue;
      const falling = new D(r.moneyOut).minus(r.moneyIn);
      const open = new D(r.opening);
      if (falling.lte(0)) {
        // Already at or below zero, but not falling.
        if (open.lt(0)) ranOut = new D(0);
        break;
      }
      // One-off receipts land at the start of the month, so they are spent before the shortfall.
      const available = open.plus(r.moneyIn).minus(new D(r.moneyOut).minus(r.netBurn));
      ranOut = new D(r.month - 1).plus(available.lte(0) ? 0 : D.min(1, available.div(r.netBurn)));
      break;
    }
    const first = rows[0]!;
    const last = rows[rows.length - 1]!;
    if (ranOut) {
      const v = months(ranOut);
      const flat = plan.events.length === 0 && new D(plan.growthPct.value).isZero();
      return {
        value: v,
        working: flat
          ? `${f(money(new D(first.opening), plan.currency))} ÷ ${f(money(new D(first.netBurn), plan.currency))} = ${f(v)}`
          : `Cash reaches zero in month ${ranOut.ceil().toFixed()}, after ${f(v)}`,
        inputs: inputs(),
        assumptions,
      };
    }
    if (new D(first.netBurn).lte(0)) {
      return { value: status("not-burning", "Not burning cash"), working: "Money in covers money out, so cash does not run out.", inputs: inputs(), assumptions };
    }
    if (new D(last.netBurn).lte(0)) {
      return { value: status("never-runs-out", "Doesn't run out"), working: "Revenue overtakes expenses before cash reaches zero.", inputs: inputs(), assumptions };
    }
    return { value: status("beyond-horizon", "More than 10 years"), working: "Cash is still above zero after 120 months, the longest period we model.", inputs: inputs(), assumptions };
  });

  const cashOut = calc("cash-out", "Cash-out date", "Start date + runway", () => {
    if (runwayCalc.value.kind === "status") {
      return { value: runwayCalc.value, working: runwayCalc.working, inputs: runwayCalc.inputs, assumptions: runwayCalc.assumptions };
    }
    const v = date(addFractionalMonths(plan.asOf, ranOut!));
    return {
      value: v,
      working: `${f(date(plan.asOf))} + ${f(runwayCalc.value)} = ${f(v)}`,
      inputs: [ref("Start date", date(plan.asOf), "entered"), ref("Runway", runwayCalc.value)],
      assumptions: runwayCalc.assumptions,
    };
  });

  const burn = calc("net-burn", "Net burn", "Monthly expenses + new monthly costs − monthly revenue", () => {
    const r = rows[0] ?? forecast(plan, 1)[0]!;
    const b = new D(r.netBurn);
    const c = plan.currency;
    const out = b.plus(amount(plan.revenue, "monthly revenue", c));
    return {
      value: b.gt(0) ? money(b, c) : status("not-burning", "Not burning cash"),
      working: `${f(money(out, c))} − ${f(money(amount(plan.revenue, "monthly revenue", c), c))} = ${f(money(b, c))}`,
      inputs: [
        moneyRef("Monthly expenses", plan.expenses),
        moneyRef("Monthly revenue", plan.revenue),
        ...plan.events.filter((e) => e.monthlyCost && e.month === 1).map((e) => moneyRef(e.label, e.monthlyCost!)),
      ],
      assumptions: ["Shown for the first month of the plan. Costs that start later are in the forecast."],
    };
  });

  const crossing = rows.findIndex((r) => new D(r.netBurn).lte(0));
  return { months: rows, netBurn: burn, runway: runwayCalc, cashOut, turnsPositive: crossing > 0 && !ranOut ? crossing + 1 : null };
}

/** How many months of runway a change adds or removes. Null when either side has no end date. */
export function runwayChange(before: Calc, after: Calc): Calc {
  return calc("runway-change", "Change in runway", "Runway with the plan − runway at today's pace", () => {
    const b = before.value, a = after.value;
    const inputs = [ref("Runway at today's pace", b), ref("Runway with the plan", a)];
    if (b.kind !== "months" || a.kind !== "months") return { value: status("none", `${f(b)} → ${f(a)}`), working: `${f(b)} → ${f(a)}`, inputs, assumptions: [] };
    const v = months(new D(a.value).minus(b.value));
    return { value: v, working: `${f(a)} − ${f(b)} = ${f(v)}`, inputs, assumptions: [] };
  });
}
