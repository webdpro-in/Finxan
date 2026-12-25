import { calc, f, moneyRef, numberRef, percentRef, ref } from "./calc";
import { cashResult, runwayChange, type CashEvent, type CashPlan, type CashResult } from "./cash";
import { checkCapTable, exitProceeds, pricedRound, type Holder, type PoolMode, type RoundResult } from "./equity";
import { D, amount, money, nonNegative, num, percent } from "./money";
import { EngineError, type Calc, type Currency, type MoneyInput, type NumInput } from "./types";

export interface Hire {
  id: string;
  role: string;
  /** Full monthly cost to the company, per person. */
  monthlyCost: MoneyInput;
  count: number;
  startMonth: number;
}

export interface FounderData {
  asOf: string;
  cash: MoneyInput;
  revenue: MoneyInput;
  expenses: MoneyInput;
  holders: Holder[];
  hires: Hire[];
}

/** One set of what-if choices. Everything here is an assumption by nature. */
export interface FounderScenario {
  growthPct: string;
  extraHires: string;
  hireCost: string;
  raise: string;
  preMoney: string;
  closeMonth: string;
  poolPct: string;
  poolMode: PoolMode;
  exitValue: string;
}

export interface FounderResult {
  today: CashResult;
  plan: CashResult;
  runwayChange: Calc;
  events: CashEvent[];
  ownershipNow: Calc;
  /** Null when nothing is raised and the pool does not change. */
  round: RoundResult | null;
  /** Ownership after the round, or today's when there is no round. */
  ownershipAfter: Calc;
  exitNow: Calc;
  exitAfter: Calc;
}

const assumed = (value: string): NumInput => ({ value, source: "assumed" });
const zero = assumed("0");

export function founderModel(data: FounderData, s: FounderScenario, currency: Currency): FounderResult {
  const m = (amt: string): MoneyInput => ({ amount: amt, currency, source: "assumed" });
  const base: CashPlan = { asOf: data.asOf, currency, cash: data.cash, revenue: data.revenue, expenses: data.expenses, growthPct: zero, events: [] };

  const events: CashEvent[] = data.hires.map((h) => ({
    month: h.startMonth,
    label: h.count > 1 ? `${h.count} × ${h.role}` : h.role,
    kind: "hire",
    monthlyCost: { ...h.monthlyCost, amount: safeTimes(h.monthlyCost.amount, h.count) },
  }));
  const extra = safeTimes(s.hireCost, +s.extraHires || 0);
  if (+s.extraHires > 0) events.push({ month: 1, label: `${s.extraHires} extra ${s.extraHires === "1" ? "hire" : "hires"}`, kind: "hire", monthlyCost: m(extra) });
  const raises = isPositive(s.raise);
  if (raises) events.push({ month: Math.max(1, Math.round(+s.closeMonth) || 1), label: "Funding round", kind: "round", once: m(s.raise) });

  const today = cashResult(base);
  const plan = cashResult({ ...base, growthPct: assumed(s.growthPct), events });

  const mine = data.holders.filter((h) => h.me);
  const ownershipNow = calc("my-ownership", "My ownership", "My share of the company today", () => {
    checkCapTable(data.holders);
    if (!mine.length) throw new EngineError("missing", "Mark which owner is you to see this");
    const v = percent(mine.reduce((t, h) => t.plus(h.pct.value), new D(0)));
    return { value: v, working: f(v), inputs: mine.map((h) => percentRef(h.name, h.pct)), assumptions: ["Fully diluted: the ESOP pool counts as if every option were used."] };
  });

  const poolNow = data.holders.filter((h) => h.kind === "pool").reduce((t, h) => t.plus(isPositive(h.pct.value) ? h.pct.value : 0), new D(0));
  const poolGrows = isPositive(s.poolPct) && new D(s.poolPct).gt(poolNow);
  const round = raises || poolGrows
    ? pricedRound({ raise: m(raises ? s.raise : "0"), preMoney: m(s.preMoney), poolPct: assumed(s.poolPct || "0"), poolMode: s.poolMode }, data.holders, currency)
    : null;
  const ownershipAfter = round ? round.mine : { ...ownershipNow, id: "my-ownership-after", label: "My ownership with this plan" };

  const exitFor = (own: Calc, id: string, label: string): Calc => {
    if (own.value.kind !== "percent") return { ...own, id, label };
    return { ...exitProceeds(m(s.exitValue), { value: own.value.value, source: "calculated" }, currency), id, label };
  };
  return {
    today,
    plan,
    runwayChange: runwayChange(today.runway, plan.runway),
    events,
    ownershipNow,
    round,
    ownershipAfter,
    exitNow: exitFor(ownershipNow, "exit-now", "My exit proceeds with today's stake"),
    exitAfter: exitFor(ownershipAfter, "exit-after", "My exit proceeds after the round"),
  };
}

/** What one planned hire does to runway on its own, with nothing else changed. */
export function hireImpact(data: FounderData, hire: Hire, currency: Currency): { runway: Calc; change: Calc; yearly: Calc } {
  const base: CashPlan = { asOf: data.asOf, currency, cash: data.cash, revenue: data.revenue, expenses: data.expenses, growthPct: zero, events: [] };
  const before = cashResult(base);
  const cost = { ...hire.monthlyCost, amount: safeTimes(hire.monthlyCost.amount, hire.count) };
  const after = cashResult({ ...base, events: [{ month: hire.startMonth, label: hire.role, kind: "hire", monthlyCost: cost }] });
  const yearly = calc("hire-yearly", "Yearly cost", "Monthly cost per person × people × 12", () => {
    const c = nonNegative(amount(hire.monthlyCost, "monthly cost", currency), "Monthly cost");
    const people: NumInput = { value: String(hire.count), source: "entered" };
    const v = money(c.times(num(people, "people")).times(12), currency);
    return { value: v, working: `${f(money(c, currency))} × ${hire.count} × 12 = ${f(v)}`, inputs: [moneyRef("Monthly cost per person", hire.monthlyCost), numberRef("People", people), ref("Months", { kind: "number", value: "12" }, "assumed")], assumptions: ["No pay rises or hiring fees."] };
  });
  return { runway: after.runway, change: runwayChange(before.runway, after.runway), yearly };
}

export function isPositive(v: string): boolean {
  return /^\+?\d+(\.\d+)?$/.test(v.trim()) && new D(v).gt(0);
}
/** Multiplies when the text is a number; otherwise passes it on so the engine can report the bad input. */
function safeTimes(v: string, by: number): string {
  return /^[+-]?\d+(\.\d+)?$/.test(v.trim()) ? new D(v).times(by).toFixed() : v;
}
