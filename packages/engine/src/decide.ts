import { calc, f, ref } from "./calc";
import { addMonths } from "./dates";
import { founderModel, type FounderData, type FounderResult, type FounderScenario } from "./founder";
import { roomToFall } from "./read";
import type { HoldingResult, InvestorResult, InvestorScenario } from "./investor";
import { D, money, percent, type Dec } from "./money";
import { ownerModel, type OwnerData, type OwnerScenario } from "./owner";
import { EngineError, type Calc, type Currency } from "./types";

/** What the person says matters. finxan only checks options against it, and never sets it for them. */
export interface FounderGoal { /** Cash must last at least this many months. */ months: string; /** They must keep at least this share. */ share: string; first: "cash" | "share" }
export interface OwnerGoal { first: "profit" | "cash" }
export interface Option<P> { id: string; name: string; plan: P }
export interface Verdict { id: string; name: string; meets: boolean; /** Which limits it breaks. */ misses: string[]; results: Calc[] }
/** `best` is null when nothing meets every limit. The list is ordered by fit. */
export interface Decision { best: Verdict | null; list: Verdict[] }

/** Running out never counts as endless. Anything finxan can't work out counts as nothing. */
const endless = (c: Calc) => c.value.kind === "status" && ["never-runs-out", "beyond-horizon", "not-burning"].includes(c.value.code);
const size = (c: Calc): Dec => (endless(c) ? new D("1e9") : c.value.kind === "money" ? new D(c.value.amount) : c.value.kind === "months" || c.value.kind === "percent" ? new D(c.value.value) : new D("-1e9"));
const limit = (v: string) => (/^\d+(\.\d+)?$/.test(v.trim()) ? new D(v) : new D(0));

function rank(list: { v: Verdict; keys: Dec[] }[]): Decision {
  list.sort((a, b) => Number(b.v.meets) - Number(a.v.meets) || a.v.misses.length - b.v.misses.length || a.keys.reduce((r, k, i) => r || b.keys[i]!.cmp(k), 0));
  const sorted = list.map((x) => x.v);
  return { best: sorted[0]?.meets ? sorted[0] : null, list: sorted };
}
export function decideFounder(data: FounderData, options: Option<FounderScenario>[], goal: FounderGoal, currency: Currency): Decision {
  return rank(options.map((o) => {
    const r = founderModel(data, o.plan, currency), cash = r.plan.runway, own = r.ownershipAfter;
    const misses = [...(size(cash).lt(limit(goal.months)) ? ["cash"] : []), ...(size(own).lt(limit(goal.share)) ? ["share"] : [])], keys = [size(cash), size(own)];
    return { v: { id: o.id, name: o.name, meets: !misses.length, misses, results: [{ ...cash, label: "Cash lasts" }, { ...own, label: "You keep" }] }, keys: goal.first === "cash" ? keys : keys.reverse() };
  }));
}
/** A plan is out when cash would fall below the owner's own safety level. */
export function decideOwner(data: OwnerData, options: Option<OwnerScenario>[], goal: OwnerGoal, currency: Currency): Decision {
  return rank(options.map((o) => {
    const r = ownerModel(data, o.plan, currency), low = r.plan.lowest, misses = size(r.cushion).lt(0) ? ["safety"] : [], keys = [size(r.plan.profit), size(low)];
    return { v: { id: o.id, name: o.name, meets: !misses.length, misses, results: [{ ...r.plan.profit, label: "Profit a month" }, { ...low, label: "Lowest cash" }] }, keys: goal.first === "profit" ? keys : keys.reverse() };
  }));
}

/** Months to allow for finding investors and closing. Common guidance is three to six, so finxan uses the careful end. */
export const RAISE_MONTHS = 6;
export function raiseBy(r: FounderResult): Calc {
  return calc("raise-by", "Start raising by", `Day cash runs out at today's pace − ${RAISE_MONTHS} months`, () => {
    const out = r.today.cashOut.value;
    if (out.kind !== "date") throw new EngineError("missing", "Cash doesn’t run out at today’s pace");
    const value = { kind: "date" as const, value: addMonths(out.value, -RAISE_MONTHS) };
    return { value, working: `${f(out)} − ${RAISE_MONTHS} months = ${f(value)}`, inputs: [ref("Cash runs out", out), ref("Time to raise", { kind: "months", value: String(RAISE_MONTHS) }, "assumed")], assumptions: ["Raising often takes three to six months. Yours could be faster or slower."] };
  });
}

const amt = (c: Calc) => new D(c.value.kind === "money" ? c.value.amount : 0);
/** Money already back, for each unit invested. Fund managers call it DPI. */
export function cashBack(r: InvestorResult): Calc {
  return calc("dpi", "Cash back (DPI)", "Money already received ÷ total invested", () => {
    if (amt(r.invested).lte(0)) throw new EngineError("missing", "Add an investment to see this");
    const value = { kind: "multiple" as const, value: amt(r.realised).div(amt(r.invested)).toFixed() };
    return { value, working: `${f(r.realised.value)} ÷ ${f(r.invested.value)} = ${f(value)}`, inputs: [ref("Money received", r.realised.value), ref("Total invested", r.invested.value)], assumptions: ["Counts only money you’ve received. Estimates are left out."] };
  });
}
const held = (r: InvestorResult) => r.holdings.filter((h) => h.holding.status === "estimated" && h.value.value.kind === "money");
/** One group's part of everything still held. */
function partOf(id: string, label: string, r: InvestorResult, rows: HoldingResult[]): Calc {
  return calc(id, label, "Their estimated value ÷ all estimated value", () => {
    const all = amt(r.estimated), some = rows.reduce((t, h) => t.plus(amt(h.value)), new D(0));
    if (all.lte(0)) throw new EngineError("missing", "Add a valuation to see this");
    const value = percent(some.div(all).times(100));
    return { value, working: `${f({ ...r.estimated.value, amount: some.toFixed() } as Calc["value"])} ÷ ${f(r.estimated.value)} = ${f(value)}`, inputs: [...rows.map((h) => ref(h.holding.company, h.value.value)), ref("All estimated value", r.estimated.value)], assumptions: ["Uses the latest valuation of each company you still hold."] };
  });
}
/** How many times today's valuations the companies still held must sell for, to reach a target on everything invested. */
export function neededExit(r: InvestorResult, s: InvestorScenario, target: string, currency: Currency): Calc {
  return calc("needed-exit", "Exit value you’d need", "(Target × total invested − money received) ÷ (estimated value × (100% − future dilution) × (100% − loss))", () => {
    if (!/^\d+(\.\d+)?$/.test(target)) throw new EngineError("missing", "Add a target to see this");
    const keep = new D(100).minus(limit(s.dilutionPct)).div(100).times(new D(100).minus(limit(s.lossPct)).div(100)), base = amt(r.estimated).times(keep), gap = new D(target).times(amt(r.invested)).minus(amt(r.realised));
    if (amt(r.invested).lte(0)) throw new EngineError("missing", "Add an investment to see this");
    if (base.lte(0)) throw new EngineError("missing", "Nothing you still hold has value to grow");
    const value = { kind: "multiple" as const, value: D.max(gap, 0).div(base).toFixed() };
    return { value, working: `(${target} × ${f(r.invested.value)} − ${f(r.realised.value)}) ÷ ${f(money(base, currency))} = ${f(value)}`, inputs: [ref("Target", { kind: "multiple", value: target }, "assumed"), ref("Total invested", r.invested.value), ref("Money received", r.realised.value), ref("Estimated value", r.estimated.value), ref("Future dilution", percent(limit(s.dilutionPct)), "assumed"), ref("Loss", percent(limit(s.lossPct)), "assumed")], assumptions: ["Every company still held sells at the same multiple of its latest valuation.", "Ignores liquidation preferences, fees and tax."] };
  });
}

/** Something worth a look, in plain words, with the number behind it. It points at a fact and never says what to do with an investment. */
export interface Check { id: string; title: string; why: string; calc: Calc; page: string; urgent?: boolean }
export function founderChecks(data: FounderData, s: FounderScenario, r: FounderResult, currency: Currency): Check[] {
  const out: Check[] = [], by = raiseBy(r), alone = founderModel(data, { ...s, raise: "0" }, currency).plan.runway;
  if (by.value.kind === "date") { const late = by.value.value <= data.asOf; out.push({ id: "raise-by", title: late ? "Less than six months of cash at today’s pace" : "When to start raising", why: late ? "Raising often takes three to six months, so time is short." : "Raising often takes three to six months. This counts back six from the day cash runs out at today’s pace.", calc: late ? { ...r.today.runway, label: "Runway today" } : by, page: "funding", urgent: late }); }
  if (+s.raise > 0 && !endless(alone) && alone.value.kind === "months") out.push({ id: "no-round", title: "If the round doesn’t happen", why: "Your hires and growth stay the same, but the money never arrives.", calc: { ...alone, label: "Cash would last" }, page: "scenarios", urgent: size(alone).lt(RAISE_MONTHS) });
  return out;
}
export const STALE_DAYS = 365;
export function investorChecks(r: InvestorResult): Check[] {
  const out: Check[] = [], all = held(r), old = all.filter((h) => (h.ageDays ?? 0) > STALE_DAYS), top = [...all].sort((a, b) => amt(b.value).cmp(amt(a.value)))[0], below = all.filter((h) => amt(h.value).lt(amt(h.invested)));
  if (old.length) out.push({ id: "stale", title: old.length === 1 ? "One valuation is over a year old" : `${old.length} valuations are over a year old`, why: `${old.map((h) => h.holding.company).join(", ")}. The real value may have moved a lot.`, calc: partOf("stale", "Part of your estimate", r, old), page: "holdings", urgent: true });
  if (top && all.length > 1) { const c = partOf("top", "Part of what you hold", r, [top]); if (size(c).gte(40)) out.push({ id: "top", title: `Much of it rests on ${top.holding.company}`, why: "If this one company does badly, so does the whole portfolio.", calc: c, page: "exits" }); }
  if (below.length) out.push({ id: "below", title: below.length === 1 ? `${below[0]!.holding.company} is below what you paid` : `${below.length} companies are below what you paid`, why: "Going by the latest valuation.", calc: below.length === 1 ? { ...below[0]!.moic, label: "Times your money" } : partOf("below", "Part of what you hold", r, below), page: "holdings" });
  return out;
}
export function ownerChecks(data: OwnerData, r: ReturnType<typeof ownerModel>, simple = false): Check[] {
  const out: Check[] = [], late = data.receivables.filter((b) => b.due && b.due < data.asOf);
  if (r.cushion.value.kind === "money" && size(r.cushion).lt(0)) out.push({ id: "safety", title: "Cash falls below your safety level", why: "This is how far below it goes with your plan.", calc: r.cushion, page: "cashflow", urgent: true });
  else if (r.cushion.value.kind === "money" && r.plan.expenses.value.kind === "money" && size(r.cushion).lt(size(r.plan.expenses).div(2))) out.push({ id: "thin", title: "You’re close to your safety level", why: "The room left is less than half of one month’s costs, so one late payment could use it up.", calc: r.cushion, page: "cashflow", urgent: true });
  if (late.length) out.push({ id: "late", title: late.length === 1 ? "One customer is late paying" : `${late.length} customers are late paying`, why: late.map((b) => b.party).join(", "), calc: calc("late", "Owed and late", "Sum of customer bills past their due date", () => { const v = money(late.reduce((t, b) => t.plus(/^\d+(\.\d+)?$/.test(b.amount.amount) ? b.amount.amount : 0), new D(0)), data.cash.currency); return { value: v, working: `${late.map((b) => f(money(new D(/^\d+(\.\d+)?$/.test(b.amount.amount) ? b.amount.amount : 0), b.amount.currency))).join(" + ")} = ${f(v)}`, inputs: late.map((b) => ref(b.party, { kind: "money", ...b.amount }, b.amount.source)), assumptions: [] }; }), page: "cashflow", urgent: true });
  if (!simple) { const room = roomToFall(data, r); if (room.value.kind === "percent") out.push({ id: "room", title: "How far sales can fall", why: "Below this, you stop covering your costs.", calc: room, page: "profit", urgent: size(room).lt(15) }); }
  return out;
}
