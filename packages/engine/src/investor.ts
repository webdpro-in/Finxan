import { calc, f, ref, status } from "./calc";
import { addMonths, daysBetween, parseDate } from "./dates";
import { NO_PREFERENCES, share } from "./equity";
import { D, amount, convert, money, nonNegative, num, number, percent, type Dec, type FxRate } from "./money";
import { irr, moic, type Flow } from "./returns";
import { EngineError, type Calc, type Currency, type InputRef, type MoneyInput, type NumInput } from "./types";

export interface Holding {
  id: string;
  company: string;
  invested: MoneyInput;
  date: string;
  ownershipPct: NumInput;
  /** Whole-company value at the latest priced round. */
  valuation: MoneyInput;
  valuationDate: string;
  /** realised: sold or written off, so the money back is a fact. estimated: still held. */
  status: "estimated" | "realised";
  proceeds?: MoneyInput;
  proceedsDate?: string;
  /** Needed when the holding's currency differs from the workspace currency. */
  fx?: FxRate;
}

export interface InvestorScenario {
  /** Exit value as a multiple of the latest valuation. */
  exitMultiple: string;
  exitYears: string;
  dilutionPct: string;
  /** Share of the exit value that is lost. */
  lossPct: string;
}

export interface HoldingResult {
  holding: Holding;
  invested: Calc;
  value: Calc;
  moic: Calc;
  irr: Calc;
  /** Days since the valuation. Null once realised. */
  ageDays: number | null;
}

export interface InvestorResult {
  holdings: HoldingResult[];
  invested: Calc;
  value: Calc;
  realised: Calc;
  estimated: Calc;
  moic: Calc;
  irr: Calc;
  count: Calc;
  exit: { proceeds: Calc; moic: Calc; irr: Calc; date: string };
  /** Holdings left out of the totals because something is missing. */
  excluded: string[];
}

const ESTIMATE = "Estimated from the last priced round. It is not a price anyone has agreed to pay today.";
const FX_NOTE = "Money in and value use the same exchange rate, so currency gains are not measured.";

function fxInputs(h: Holding, c: Currency): InputRef[] {
  return h.invested.currency !== c && h.fx ? [ref(`${h.fx.from} to ${h.fx.to} rate on ${h.fx.date}`, { kind: "number", value: h.fx.rate }, "entered")] : [];
}

/** Money in, value today, and the dates, all in workspace currency. Throws when anything is missing. */
function core(h: Holding, c: Currency) {
  const own = h.invested.currency;
  const inD = nonNegative(amount(h.invested, "amount invested", own), "Amount invested");
  parseDate(h.date, "Investment date");
  const cv = (v: Dec) => convert(v, own, c, h.fx);
  if (h.status === "realised") {
    if (!h.proceeds) throw new EngineError("missing", "Add the money received to see this");
    parseDate(h.proceedsDate ?? "", "the date money was received");
    return { invested: cv(inD), value: cv(nonNegative(amount(h.proceeds, "money received", own), "Money received")), fx: h.fx };
  }
  const val = nonNegative(amount(h.valuation, "latest valuation", own), "Latest valuation");
  parseDate(h.valuationDate, "valuation date");
  return { invested: cv(inD), value: cv(val.times(share(h.ownershipPct, "Ownership")).div(100)), fx: h.fx };
}

export function holdingModel(h: Holding, asOf: string, c: Currency): HoldingResult {
  const real = h.status === "realised";
  const notes = [...(real ? [] : [ESTIMATE]), ...(h.invested.currency !== c ? [FX_NOTE] : [])];
  const invested = calc("invested", "Invested", "Amount paid in", () => {
    const x = core(h, c);
    return { value: money(x.invested, c), working: f(money(x.invested, c)), inputs: [ref("Amount invested", money(new D(h.invested.amount), h.invested.currency), h.invested.source), ...fxInputs(h, c)], assumptions: h.invested.currency !== c ? [FX_NOTE] : [] };
  });
  const value = calc("holding-value", real ? "Money received" : "Estimated value", real ? "Money received from the sale or write-off" : "Latest company valuation × ownership", () => {
    const x = core(h, c);
    const v = money(x.value, c);
    return {
      value: v,
      working: real ? f(v) : `${f(money(new D(h.valuation.amount), h.valuation.currency))} × ${f(percent(new D(h.ownershipPct.value)))} = ${f(v)}`,
      inputs: real
        ? [ref("Money received", money(new D(h.proceeds!.amount), h.proceeds!.currency), h.proceeds!.source), ...fxInputs(h, c)]
        : [ref(`Company valuation on ${f({ kind: "date", value: h.valuationDate })}`, money(new D(h.valuation.amount), h.valuation.currency), h.valuation.source), ref("Ownership", percent(new D(h.ownershipPct.value)), h.ownershipPct.source), ...fxInputs(h, c)],
      assumptions: notes,
    };
  });
  const guard = <T,>(run: (x: ReturnType<typeof core>) => T, id: string, label: string) => {
    try { return run(core(h, c)); } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      return calc(id, label, "", () => { throw e; });
    }
  };
  return {
    holding: h,
    invested,
    value,
    moic: guard((x) => moic(x.invested, x.value, c, notes), "moic", "MOIC"),
    irr: guard((x) => irr([{ date: h.date, amount: x.invested.negated().toFixed() }, { date: real ? h.proceedsDate! : asOf, amount: x.value.toFixed() }], c, real ? notes : ["Treats today's estimated value as if it were received today.", ...notes]), "irr", "IRR"),
    ageDays: real || !h.valuationDate ? null : safeAge(h.valuationDate, asOf),
  };
}
const safeAge = (from: string, to: string) => { try { return Math.max(0, daysBetween(from, to)); } catch { return null; } };

export function investorModel(holdings: Holding[], s: InvestorScenario, asOf: string, c: Currency): InvestorResult {
  const results = holdings.map((h) => holdingModel(h, asOf, c));
  const ok = results.filter((r) => r.invested.value.kind === "money" && r.value.value.kind === "money");
  const amt = (x: Calc) => new D(x.value.kind === "money" ? x.value.amount : 0);
  const $ = (v: Dec) => money(v, c);
  const sum = (rows: HoldingResult[], pick: (r: HoldingResult) => Calc) => rows.reduce((t, r) => t.plus(amt(pick(r))), new D(0));
  const held = ok.filter((r) => r.holding.status === "estimated");
  const done = ok.filter((r) => r.holding.status === "realised");
  const need = () => { if (!ok.length) throw new EngineError("missing", "Add a holding to see this"); };

  const total = (id: string, label: string, formula: string, rows: HoldingResult[], pick: (r: HoldingResult) => Calc, notes: string[]) =>
    calc(id, label, formula, () => {
      need();
      const v = $(sum(rows, pick));
      return { value: v, working: rows.length ? `${rows.map((r) => f(pick(r).value)).join(" + ")} = ${f(v)}` : f(v), inputs: rows.map((r) => ref(r.holding.company, pick(r).value)), assumptions: notes };
    });

  const investedAll = sum(ok, (r) => r.invested), valueAll = sum(ok, (r) => r.value);
  const flows = (rows: HoldingResult[], end: (r: HoldingResult) => Flow): Flow[] => rows.flatMap((r) => [{ date: r.holding.date, amount: amt(r.invested).negated().toFixed() }, end(r)]);
  const actual = (r: HoldingResult): Flow => ({ date: r.holding.status === "realised" ? r.holding.proceedsDate! : asOf, amount: amt(r.value).toFixed() });

  // What-if exit for everything still held.
  const years = Math.max(0, Math.round(+s.exitYears * 12) || 0);
  const exitDate = addMonths(asOf, years);
  const factor = () => {
    const mult = nonNegative(num({ value: s.exitMultiple, source: "assumed" }, "exit value"), "Exit value");
    const dil = share({ value: s.dilutionPct, source: "assumed" }, "Future dilution");
    const loss = share({ value: s.lossPct, source: "assumed" }, "Loss");
    return { mult, dil, loss, k: mult.times(new D(100).minus(dil)).div(100).times(new D(100).minus(loss)).div(100) };
  };
  const proceeds = calc("exit-total", "Total value at exit", "Estimated value × exit multiple × (100% − future dilution) × (100% − loss) + money already received", () => {
    need();
    const x = factor();
    const est = sum(held, (r) => r.value), got = sum(done, (r) => r.value);
    const v = $(est.times(x.k).plus(got));
    return {
      value: v,
      working: `${f($(est))} × ${f({ kind: "multiple", value: x.mult.toFixed() })} × (100% − ${f(percent(x.dil))}) × (100% − ${f(percent(x.loss))}) + ${f($(got))} = ${f(v)}`,
      inputs: [ref("Estimated value today", $(est)), ref("Exit value against latest valuation", { kind: "multiple", value: x.mult.toFixed() }, "assumed"), ref("Future dilution", percent(x.dil), "assumed"), ref("Loss", percent(x.loss), "assumed"), ref("Money already received", $(got))],
      assumptions: [NO_PREFERENCES, "Every company still held exits on the same date at the same multiple.", ESTIMATE],
    };
  });
  const exitIrr = proceeds.value.kind === "money"
    ? irr(flows(ok, (r) => (r.holding.status === "realised" ? actual(r) : { date: exitDate, amount: amt(r.value).times(factor().k).toFixed() })), c, ["Every company still held exits on the same date at the same multiple."])
    : calc("irr", "IRR", "", () => { throw new EngineError("missing", f(proceeds.value)); });

  return {
    holdings: results,
    invested: total("total-invested", "Total invested", "Sum of every amount paid in", ok, (r) => r.invested, []),
    value: total("current-value", "Current value", "Estimated value of what you hold + money already received", ok, (r) => r.value, held.length ? [ESTIMATE] : []),
    realised: total("realised", "Realised", "Money already received", done, (r) => r.value, []),
    estimated: total("estimated", "Estimated", "Latest valuation × ownership, for companies still held", held, (r) => r.value, [ESTIMATE]),
    moic: moic(investedAll, valueAll, c, held.length ? [ESTIMATE] : []),
    irr: irr(flows(ok, actual), c, ["Treats estimated values as if they were received today."]),
    count: calc("holdings", "Holdings", "Companies still held", () => { need(); const v = number(new D(held.length)); return { value: v, working: `${held.length} held, ${done.length} realised`, inputs: ok.map((r) => ref(r.holding.company, status("none", r.holding.status === "realised" ? "Realised" : "Held"), "entered")), assumptions: [] }; }),
    exit: { proceeds, moic: proceeds.value.kind === "money" ? moic(investedAll, amt(proceeds), c, [NO_PREFERENCES]) : { ...proceeds, id: "moic", label: "MOIC" }, irr: exitIrr, date: exitDate },
    excluded: results.filter((r) => !ok.includes(r)).map((r) => r.holding.company || "Unnamed holding"),
  };
}

/** One company, one exit. Exit value is for the whole company. */
export function modelExit(h: Holding, exitValue: MoneyInput, exitDate: string, dilutionPct: NumInput, c: Currency): { proceeds: Calc; moic: Calc; irr: Calc } {
  const own = h.invested.currency;
  const proceeds = calc("exit-proceeds", "Money back at exit", "Exit value × ownership × (100% − future dilution)", () => {
    const e = nonNegative(amount(exitValue, "exit value", own), "Exit value");
    const o = share(h.ownershipPct, "Ownership"), d = share(dilutionPct, "Future dilution");
    const v = money(convert(e.times(o).div(100).times(new D(100).minus(d)).div(100), own, c, h.fx), c);
    return {
      value: v,
      working: `${f(money(e, own))} × ${f(percent(o))} × (100% − ${f(percent(d))}) = ${f(v)}`,
      inputs: [ref("Exit value", money(e, own), exitValue.source), ref("Ownership today", percent(o), h.ownershipPct.source), ref("Future dilution", percent(d), dilutionPct.source), ...fxInputs(h, c)],
      assumptions: [NO_PREFERENCES, "Before taxes and fees."],
    };
  });
  if (proceeds.value.kind !== "money") return { proceeds, moic: { ...proceeds, id: "moic", label: "MOIC" }, irr: { ...proceeds, id: "irr", label: "IRR" } };
  const inv = holdingModel(h, exitDate, c).invested;
  if (inv.value.kind !== "money") return { proceeds, moic: inv, irr: inv };
  return {
    proceeds,
    moic: moic(new D(inv.value.amount), new D(proceeds.value.amount), c, [NO_PREFERENCES]),
    irr: irr([{ date: h.date, amount: new D(inv.value.amount).negated().toFixed() }, { date: exitDate, amount: proceeds.value.amount }], c),
  };
}
