import { unitsToKeepProfit } from "./business";
import { calc, f, moneyRef, numberRef, percentRef, ref } from "./calc";
import { cashResult, runwayChange } from "./cash";
import { formatLongMonth, formatValue } from "./format";
import { founderModel, type FounderData, type FounderResult, type FounderScenario } from "./founder";
import type { Holding, InvestorResult } from "./investor";
import { D, amount, money, months as monthsOf, multiple, num, number, percent, type Dec } from "./money";
import type { OwnerData, OwnerResult, OwnerScenario } from "./owner";
import { EngineError, type Calc, type Currency, type MoneyInput } from "./types";

/** One plain sentence about what a page's numbers mean. {0} and {1} stand for results that open to their formula. */
export interface Read { id: string; tone: "good" | "watch" | "info"; text: string; calcs: Calc[] }
/** The main point of a page, then up to three things worth noticing. */
export interface PageRead { head: string | null; points: Read[] }

const known = (c: Calc) => c.value.kind !== "status";
/** A sentence only exists when every number in it does. */
const say = (id: string, tone: Read["tone"], text: string, ...calcs: Calc[]): Read[] => (calcs.every(known) ? [{ id, tone, text, calcs }] : []);
export const readText = (r: Pick<Read, "text" | "calcs">): string => r.text.replace(/\{(\d)\}/g, (_, i: string) => formatValue(r.calcs[+i]!.value));
const headOf = (r: Read[]) => (r[0] ? readText(r[0]) : null);
const val = (c: Calc): Dec => (c.value.kind === "money" ? new D(c.value.amount) : "value" in c.value && c.value.kind !== "date" ? new D(c.value.value) : new D(0));
const need = (c: Calc): Dec => { if (!known(c)) throw new EngineError("missing", f(c.value)); return val(c); };
const ratio = (id: string, label: string, formula: string, a: Calc, b: Calc, assumptions: string[] = []): Calc => calc(id, label, formula, () => {
  const x = need(a), y = need(b);
  if (y.lte(0)) throw new EngineError("missing", `${b.label} is zero, so there is nothing to compare with`);
  const v = percent(x.div(y).times(100));
  return { value: v, working: `${f(a.value)} ÷ ${f(b.value)} = ${f(v)}`, inputs: [ref(a.label, a.value), ref(b.label, b.value)], assumptions };
});

export function hiringRead(data: FounderData, s: FounderScenario, r: FounderResult, currency: Currency): PageRead {
  const people = data.hires.reduce((n, h) => n + h.count, 0);
  if (!people) return { head: null, points: [] };
  const cost = calc("hires-monthly", "All planned hires, a month", "Sum of monthly cost × people", () => {
    const each = data.hires.map((h) => amount(h.monthlyCost, `monthly cost for ${h.role}`, currency).times(h.count)), v = money(each.reduce((t, x) => t.plus(x), new D(0)), currency);
    return { value: v, working: `${each.map((x) => f(money(x, currency))).join(" + ")} = ${f(v)}`, inputs: data.hires.map((h) => moneyRef(h.count > 1 ? `${h.role}, each of ${h.count}` : h.role, h.monthlyCost)), assumptions: ["Once everyone has started. No pay rises or hiring fees."] };
  });
  const run = (hires: FounderData["hires"]) => cashResult({ asOf: data.asOf, currency, cash: data.cash, revenue: data.revenue, expenses: data.expenses, growthPct: { value: "0", source: "assumed" }, events: hires.map((h) => ({ month: h.startMonth, label: h.role, kind: "hire" as const, monthlyCost: { ...h.monthlyCost, amount: /^\d+(\.\d+)?$/.test(h.monthlyCost.amount) ? new D(h.monthlyCost.amount).times(h.count).toFixed() : h.monthlyCost.amount } })) }).runway;
  const before = run([]), after = { ...run(data.hires), label: "Runway with every hire, without a round" }, change = runwayChange(before, after);
  const shorter = calc("hires-shorter", "Runway the hires use", "Runway today − runway with every planned hire", () => { const v = monthsOf(need(change).negated()); return { value: v, working: `${f(before.value)} − ${f(after.value)} = ${f(v)}`, inputs: change.inputs, assumptions: ["At today’s pace, with no growth and no new money."] }; });
  const who = people === 1 ? "Your planned hire costs" : `Your ${people} planned hires cost`;
  const head = known(shorter) ? say("hires", "info", `${who} {0} a month and ${people === 1 ? "shortens" : "shorten"} today’s runway by {1}.`, cost, shorter) : say("hires", "info", `${who} {0} a month.`, cost);
  const each = data.hires.map((h) => ({ h, c: runwayChange(before, run([h])) })).filter((x) => known(x.c)).sort((a, b) => val(a.c).cmp(val(b.c)))[0];
  const alone = +s.raise > 0 ? { ...founderModel(data, { ...s, raise: "0" }, currency).plan.runway, label: "Cash lasts with this team and no round" } : null;
  return { head: headOf(head), points: [
    ...(alone ? say("no-round", val(alone).lt(12) ? "watch" : "info", "This team depends on your round. Without the money, cash lasts {0}.", alone) : known(after) ? say("team", val(after).lt(12) ? "watch" : "good", "With everyone hired, cash lasts {0} at today’s pace.", after) : []),
    ...(data.hires.length > 1 && each && val(each.c).lt(0) ? say("biggest", "info", `${each.h.role} makes the biggest difference: {0} of runway. Starting this role later gives you the most time back.`, { ...each.c, label: `Runway change from ${each.h.role}` }) : []),
  ] };
}

export function ownershipRead(r: FounderResult, s: FounderScenario, currency: Currency): Read[] {
  if (!r.round) return say("no-round", "info", "Your share stays at {0} until new shares are created. Set a round on the Funding page to see what changes.", { ...r.ownershipNow, label: "Your share today" });
  const pre: MoneyInput = { amount: s.preMoney, currency, source: "assumed" };
  const lost = calc("share-given", "Share you give up", "Your share today − your share after the round", () => { const v = percent(need(r.ownershipNow).minus(need(r.ownershipAfter))); return { value: v, working: `${f(r.ownershipNow.value)} − ${f(r.ownershipAfter.value)} = ${f(v)}`, inputs: [ref("Your share today", r.ownershipNow.value), ref("Your share after", r.ownershipAfter.value)], assumptions: ["In percentage points of the whole company."] }; });
  const worth = (id: string, label: string, whole: () => Dec, wholeLabel: string, share: Calc) => calc(id, label, `${wholeLabel} × your share`, () => { const w = whole(), v = money(w.times(need(share)).div(100), currency); return { value: v, working: `${f(money(w, currency))} × ${f(share.value)} = ${f(v)}`, inputs: [ref(wholeLabel, money(w, currency), "assumed"), ref("Your share", share.value)], assumptions: ["On paper only. It isn’t cash, and it depends on the valuation investors agree to."] }; });
  const a = worth("paper-now", "Your part on paper, before", () => amount(pre, "pre-money valuation", currency), "Pre-money valuation", r.ownershipNow), b = worth("paper-after", "Your part on paper, after", () => need(r.round!.postMoney), "Post-money valuation", r.ownershipAfter);
  const smaller = known(a) && known(b) && val(b).lt(val(a).minus(1));
  return [
    ...say("given", "info", "You give up {0} of the company, and the new investor gets {1}.", lost, r.round.investorPct),
    ...say("paper", smaller ? "watch" : "good", `On paper, your part goes from {0} to {1}.${smaller ? " It drops because the larger ESOP pool comes from existing owners." : " Your share is smaller, but the company is worth more."}`, a, b),
    ...(known(r.ownershipNow) && known(r.ownershipAfter) && val(r.ownershipNow).gt(50) && val(r.ownershipAfter).lte(50) ? say("half", "watch", "You would own less than half: {0}. That can affect votes, so check what the agreement says about control.", { ...r.ownershipAfter, label: "Your share after the round" }) : []),
  ];
}

/** How far sales can drop before the business stops covering its costs. */
export function roomToFall(data: OwnerData, r: OwnerResult): Calc {
  return calc("room-to-fall", "Sales can fall by", "(Sales a month − sales to break even) ÷ sales a month", () => {
    const u = num(data.units, "sales a month"), b = need(r.today.breakEven);
    if (u.lte(0)) throw new EngineError("missing", "Add your sales to see this");
    if (b.gte(u)) throw new EngineError("missing", "You sell fewer than you need to break even");
    const v = percent(u.minus(b).div(u).times(100));
    return { value: v, working: `(${f(number(u))} − ${f(number(b))}) ÷ ${f(number(u))} = ${f(v)}`, inputs: [numberRef("Sales a month", data.units), ref("Sales to break even", r.today.breakEven.value)], assumptions: ["Today’s price and costs. Loan payments are not included."] };
  });
}
/** What one sale leaves after its own cost. */
export function perSale(data: OwnerData, currency: Currency): Calc {
  return calc("per-sale", "Each sale leaves", "Price − cost of each sale", () => { const p = amount(data.price, "price", currency), c = amount(data.unitCost, "cost of each sale", currency), v = money(p.minus(c), currency); return { value: v, working: `${f(money(p, currency))} − ${f(money(c, currency))} = ${f(v)}`, inputs: [moneyRef("Price", data.price), moneyRef("Cost of each sale", data.unitCost)], assumptions: ["Before rent, salaries and other fixed costs."] }; });
}

export function cashRead(r: OwnerResult, currency: Currency): Read[] {
  const ms = r.plan.months;
  if (!ms.length) return [];
  const low = ms.reduce((a, b) => (new D(b.closing).lt(a.closing) ? b : a)), last = ms.at(-1)!, name = formatLongMonth(low.start);
  const line = (id: string, label: string, v: string, what: string) => calc(id, label, what, () => ({ value: money(new D(v), currency), working: `${what} = ${f(money(new D(v), currency))}`, inputs: [], assumptions: ["Includes your plan, listed bills and loan payments."] }));
  const out = line("low-out", `Money out in ${name}`, low.moneyOut, `Everything you pay in ${name}`), inn = line("low-in", `Money in, ${name}`, low.moneyIn, `Everything you receive in ${name}`);
  const steady = calc("steady", "Change in a normal month", `Money in − money out in ${formatLongMonth(last.start)}`, () => { const v = new D(last.moneyIn).minus(last.moneyOut); return { value: money(v.abs(), currency), working: `${f(money(new D(last.moneyIn), currency))} − ${f(money(new D(last.moneyOut), currency))} = ${f(money(v, currency))}`, inputs: [ref("Money in", money(new D(last.moneyIn), currency)), ref("Money out", money(new D(last.moneyOut), currency))], assumptions: ["The last month shown, after one-off bills have passed."] }; });
  const grows = new D(last.moneyIn).gte(last.moneyOut), cover = ratio("cover", "Room compared with a month’s costs", "Room above your safety level ÷ monthly costs", r.cushion, r.plan.expenses), short = known(r.cushion) && val(r.cushion).lt(0);
  return [
    ...say("tight", new D(low.moneyOut).gt(low.moneyIn) ? "watch" : "info", `${name} is your tightest month: {0} goes out and {1} comes in.`, out, inn),
    ...say("steady", grows ? "good" : "watch", `After the one-off bills, your cash ${grows ? "grows" : "shrinks"} by about {0} a month.`, steady),
    ...(short ? [] : say("cover", known(cover) && val(cover).lt(50) ? "watch" : "good", known(cover) && val(cover).lt(50) ? "Your room above the safety level is only {0} of one month’s costs. One late payment could use it up." : "Your room above the safety level equals {0} of one month’s costs.", cover)),
  ];
}

export function profitRead(data: OwnerData, r: OwnerResult, currency: Currency, simple: boolean): Read[] {
  const m = r.plan.margin, loss = known(m) && val(m).lt(0), room = roomToFall(data, r);
  return [
    ...(loss ? say("margin", "watch", "Your costs are higher than your sales, so each month uses up cash. Raise prices, sell more or cut costs to change that.") : say("margin", "good", "You keep {0} of everything you sell.", m)),
    ...(simple ? [] : [
      ...(known(room) ? say("room", val(room).lt(15) ? "watch" : "good", "Sales can fall by {0} before you stop covering your costs.", room) : []),
      ...say("each", "info", "Each sale leaves {0} after its own cost. That pays your rent, salaries and other fixed costs first, and the rest is profit.", perSale(data, currency)),
    ]),
  ];
}

export function loansRead(data: OwnerData, s: OwnerScenario, r: OwnerResult, currency: Currency): PageRead {
  const live = data.loans.filter((l) => +l.monthsLeft.value > 0);
  const all = calc("loan-payments", "All loan payments, a month", "Sum of your monthly loan payments", () => { if (!live.length) throw new EngineError("missing", "No loans listed"); const v = money(live.reduce((t, l) => t.plus(amount(l.emi, `payment for ${l.name}`, currency)), new D(0)), currency); return { value: v, working: `${live.map((l) => f({ kind: "money", ...l.emi })).join(" + ")} = ${f(v)}`, inputs: live.map((l) => moneyRef(l.name, l.emi)), assumptions: ["The loans you have now."] }; });
  const share = ratio("loan-share", "Loan payments as part of sales", "Loan payments ÷ monthly sales", all, r.today.revenue);
  const now = say("now", known(share) && val(share).gt(20) ? "watch" : "info", "Your loan payments take {0} of your sales.", share);
  if (!r.newEmi) return { head: headOf(say("head", "info", "You pay {0} a month on your loans.", all)), points: now };
  const back = calc("pay-back", "You pay back in total", "Loan amount + total interest", () => { const i = need(r.newInterest!), v = money(i.plus(s.newLoan), currency); return { value: v, working: `${f(money(new D(s.newLoan), currency))} + ${f(money(i, currency))} = ${f(v)}`, inputs: [ref("Loan amount", money(new D(s.newLoan), currency), "assumed"), ref("Total interest", r.newInterest!.value)], assumptions: ["No early repayment, fees or insurance."] }; });
  const load = ratio("loan-load", "New payment as part of today’s profit", "New monthly payment ÷ today’s monthly profit", r.newEmi, r.today.profit), none = known(r.today.profit) && val(r.today.profit).lte(0), safe = known(r.cushion) && val(r.cushion).gte(0);
  return { head: null, points: [
    ...say("back", "info", "You pay back {0} in total. {1} of that is interest.", back, r.newInterest!),
    ...(none ? say("load", "watch", "Today’s profit is {0}, so nothing is left over to make this payment.", r.today.profit) : say("load", known(load) && val(load).gt(50) ? "watch" : "good", "The new payment uses {0} of today’s monthly profit.", load)),
    ...say("low", safe ? "good" : "watch", safe ? "Cash stays above your safety level. Its lowest point is {0}." : "Cash falls below your safety level. Its lowest point is {0}.", r.plan.lowest),
  ] };
}

/** Shows what a price rise can cost and what a cut must bring in, using the same step both ways. */
export function pricingRead(data: OwnerData, s: OwnerScenario, currency: Currency): PageRead {
  const mine = +s.pricePct, step = Math.abs(mine) || 5;
  const gap = (pct: number) => { const to: MoneyInput = { amount: /^\d+(\.\d+)?$/.test(data.price.amount) ? new D(data.price.amount).times(new D(pct).div(100).plus(1)).toFixed() : "", currency, source: "assumed" }, keep = unitsToKeepProfit(data.price, to, data.unitCost, data.units, currency);
    return calc(`gap-${pct}`, pct > 0 ? `Sales you could lose at +${pct}%` : `Extra sales needed at −${-pct}%`, "Difference between sales today and the sales that keep today’s profit", () => { const u = num(data.units, "sales a month"), k = need(keep), v = number(u.minus(k).abs()); return { value: v, working: `${f(number(u))} and ${f(number(k))} differ by ${f(v)}`, inputs: [numberRef("Sales a month", data.units), ref("Sales that keep today’s profit", number(k))], assumptions: keep.assumptions }; }); };
  const up = gap(step), down = gap(-step), a = say("up", "good", `Raise prices ${step}% and you can lose up to {0} sales a month before you earn less than today.`, up), b = say("down", "watch", `Cut prices ${step}% and you need {0} more sales a month just to earn the same.`, down);
  const [first, second] = mine < 0 ? [b, a] : [a, b];
  return { head: headOf(first), points: [...second, ...say("each", "info", "Each sale leaves {0} today after its own cost. Price changes hit this directly, which is why small ones matter.", perSale(data, currency)), ...say("ask", "info", "finxan can’t know how your customers will react. Try the new price on one product or one week first.")] };
}

export function holdingsRead(r: InvestorResult): PageRead {
  const live = r.holdings.filter((h) => h.holding.status === "estimated" && known(h.value)), n = live.length, by = r.holdings.filter((h) => known(h.moic)).sort((a, b) => val(b.moic).cmp(val(a.moic))), top = by[0], low = by.at(-1), old = live.filter((h) => (h.ageDays ?? 0) > 365);
  const tag = (h: typeof top) => ({ ...h!.moic, label: `${h!.holding.company}, times your money` });
  return { head: n ? headOf(say("held", "info", `You still hold ${n} ${n === 1 ? "company" : "companies"}, worth about {0} on paper.`, r.estimated)) : null, points: [
    ...(by.length > 1 ? say("best", "good", `${top!.holding.company} has done best: {0} what you paid${top!.holding.status === "estimated" ? ", on paper" : ", and that money has arrived"}.`, tag(top)) : []),
    ...(by.length > 1 && val(low!.moic).lt(1) ? say("worst", "watch", val(low!.moic).isZero() ? `${low!.holding.company} returned nothing: {0} what you paid.` : `${low!.holding.company} has done worst: {0} what you paid.`, tag(low)) : []),
    ...(old.length ? say("old", "watch", `Ask ${old.map((h) => h.holding.company).join(" and ")} for a newer value. ${old.length === 1 ? "The one here is" : "Those here are"} over a year old, so your total may be wrong.`) : n ? say("fresh", "good", "Every valuation is less than a year old.") : []),
  ] };
}

export function exitRead(h: Holding, proceeds: Calc, dilution: string, r: InvestorResult): Read[] {
  const cur = h.invested.currency, even = calc("even-exit", "Sale value that returns your money", "Amount invested ÷ (your share × (100% − future dilution))", () => {
    const i = amount(h.invested, "amount invested", cur), o = num(h.ownershipPct, "Ownership"), d = new D(dilution), part = o.div(100).times(new D(100).minus(d)).div(100);
    if (part.lte(0)) throw new EngineError("missing", "Add your share to see this");
    const v = money(i.div(part), cur);
    return { value: v, working: `${f(money(i, cur))} ÷ (${f(percent(o))} × ${f(percent(new D(100).minus(d)))}) = ${f(v)}`, inputs: [moneyRef("Amount invested", h.invested), percentRef("Your share", h.ownershipPct), ref("Future dilution", percent(d), "assumed")], assumptions: ["Ignores liquidation preferences, fees and tax."] };
  });
  const times = calc("even-times", "Compared with the latest valuation", "Sale value that returns your money ÷ latest valuation", () => { const l = amount(h.valuation, "latest valuation", cur); if (l.lte(0)) throw new EngineError("missing", "Add a valuation to see this"); const v = multiple(need(even).div(l)); return { value: v, working: `${f(even.value)} ÷ ${f(money(l, cur))} = ${f(v)}`, inputs: [ref("Sale value that returns your money", even.value), moneyRef("Latest valuation", h.valuation)], assumptions: [] }; });
  const above = known(times) && val(times).gt(1), whole = calc("fund-back", "Compared with everything you invested", "Money back from this sale ÷ total invested in every company", () => { const all = need(r.invested); if (all.lte(0)) throw new EngineError("missing", "Add what you invested to see this"); const v = multiple(need(proceeds).div(all)); return { value: v, working: `${f(proceeds.value)} ÷ ${f(r.invested.value)} = ${f(v)}`, inputs: [ref("Money back from this sale", proceeds.value), ref("Total invested", r.invested.value)], assumptions: proceeds.assumptions }; });
  return [
    ...say("even", above ? "watch" : "good", `You get your money back if ${h.company} sells for {0}. That is {1} the latest valuation${above ? ", so it has to grow first" : ""}.`, even, times),
    ...(r.holdings.length > 1 ? say("whole", "info", "This one sale would return {0} everything you’ve invested, across all your companies.", whole) : []),
    ...say("luck", "info", "Many startups never reach a sale like this. Look at the lower rows in the table too."),
  ];
}

/** Says how saved scenarios differ, by the two results that matter most for each role. */
export function compareRead(role: "founder" | "owner" | "investor", list: { name: string; results: Calc[] }[]): PageRead {
  if (list.length < 2) return { head: null, points: [] };
  const LAST = new D("1e9"), size = (c: Calc) => (c.value.kind === "status" ? (["never-runs-out", "beyond-horizon", "not-burning"].includes(c.value.code) ? LAST : null) : val(c));
  const ends = (i: number) => { const x = list.map((s) => ({ s, c: s.results[i]!, n: size(s.results[i]!) })).filter((o) => o.n !== null).sort((a, b) => b.n!.cmp(a.n!)); return x.length < 2 ? null : { best: x[0]!, worst: x.at(-1)!, same: x[0]!.n!.eq(x.at(-1)!.n!), tied: x.filter((o) => o.n!.eq(x[0]!.n!)).length > 1 }; };
  const tag = (o: { s: { name: string }; c: Calc }) => ({ ...o.c, label: `${o.s.name}: ${o.c.label}` });
  if (role === "founder") {
    const cash = ends(0), own = ends(2);
    return { head: cash && !cash.same ? `“${cash.best.s.name}” makes your cash last longest.` : own && !own.same ? `“${own.best.s.name}” leaves you with the biggest share.` : null, points: [
      ...(cash && !cash.same ? known(cash.best.c) ? say("cash", "info", `Cash lasts {0} with “${cash.best.s.name}” and {1} with “${cash.worst.s.name}”.`, tag(cash.best), tag(cash.worst)) : say("cash", "info", `Cash doesn’t run out with “${cash.best.s.name}”. With “${cash.worst.s.name}” it lasts {0}.`, tag(cash.worst)) : []),
      ...(own ? own.same ? say("own", "info", "You keep the same share in each one: {0}.", tag(own.best)) : say("own", "info", `You keep {0} with “${own.best.s.name}” and {1} with “${own.worst.s.name}”.`, tag(own.best), tag(own.worst)) : []),
      ...(cash && own && !cash.same && !own.same && cash.best.s !== own.best.s && !(own.tied && size(cash.best.s.results[2]!)?.eq(own.best.n!)) ? say("trade", "watch", "The one with the longest cash isn’t the one where you keep the most. That is the trade you’re making.") : []),
    ] };
  }
  if (role === "owner") { const p = ends(0); return { head: p && !p.same ? `“${p.best.s.name}” earns the most each month.` : null, points: [] }; }
  const e = ends(0), m = ends(1);
  if (!e || e.same) return { head: null, points: [] };
  const lose = m && known(m.worst.c) && val(m.worst.c).lt(1);
  return { head: `You’d get back between ${formatValue(e.worst.c.value)} and ${formatValue(e.best.c.value)}.`, points: [
    ...say("span", "info", `“${e.best.s.name}” pays the most and “${e.worst.s.name}” the least. The gap shows how much depends on things you can’t control.`),
    ...(m ? say("floor", lose ? "watch" : "good", lose ? `With “${m.worst.s.name}” you’d get back less than you put in: {0} your money.` : `Even “${m.worst.s.name}” returns what you put in: {0} your money, counting cash you’ve already received.`, tag(m.worst)) : []),
  ] };
}
