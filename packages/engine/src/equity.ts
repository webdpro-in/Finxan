import { calc, f, moneyRef, percentRef, ref } from "./calc";
import { D, amount, money, nonNegative, num, percent, type Dec } from "./money";
import { EngineError, type Calc, type Currency, type MoneyInput, type NumInput } from "./types";

export interface Holder {
  id: string;
  name: string;
  kind: "founder" | "investor" | "pool" | "other";
  /** Marks the person using the app. */
  me?: boolean;
  pct: NumInput;
}

/**
 * post: the pool is a share of the company AFTER the round. Existing holders make room for it.
 * pre:  the pool is a share of the company BEFORE the round, and the new investor dilutes it too.
 */
export type PoolMode = "post" | "pre";

export interface RoundInput {
  raise: MoneyInput;
  preMoney: MoneyInput;
  /** Target size of the whole ESOP pool. Zero leaves the current pool as it is. */
  poolPct: NumInput;
  poolMode: PoolMode;
}

export interface RoundResult {
  postMoney: Calc;
  investorPct: Calc;
  holders: { holder: Holder; after: Calc }[];
  pool: Calc;
  mine: Calc;
}

export function checkCapTable(holders: Holder[]): void {
  if (!holders.length) throw new EngineError("missing", "Add at least one owner to see this");
  const total = holders.reduce((s, h) => s.plus(nonNegative(num(h.pct, h.name), h.name)), new D(0));
  if (total.minus(100).abs().gt("0.01")) throw new EngineError("invalid", `Ownership adds up to ${total.toDecimalPlaces(2).toFixed()}%, not 100%`);
}

export function postMoney(r: Pick<RoundInput, "raise" | "preMoney">, currency: Currency): Calc {
  return calc("post-money", "Post-money valuation", "Pre-money valuation + amount raised", () => {
    const { raise, pre, post } = roundSize(r, currency);
    return {
      value: money(post, currency),
      working: `${f(money(pre, currency))} + ${f(money(raise, currency))} = ${f(money(post, currency))}`,
      inputs: [moneyRef("Pre-money valuation", r.preMoney), moneyRef("Amount raised", r.raise)],
      assumptions: [],
    };
  });
}

function roundSize(r: Pick<RoundInput, "raise" | "preMoney">, currency: Currency) {
  const raise = nonNegative(amount(r.raise, "amount raised", currency), "Amount raised");
  const pre = amount(r.preMoney, "pre-money valuation", currency);
  if (pre.lte(0)) throw new EngineError("invalid", "Pre-money valuation must be above zero");
  return { raise, pre, post: pre.plus(raise) };
}

export function pricedRound(r: RoundInput, holders: Holder[], currency: Currency): RoundResult {
  const post = postMoney(r, currency);
  const investorPct = calc("investor-pct", "New investor stake", "Amount raised ÷ post-money valuation", () => {
    const { raise, post: p } = roundSize(r, currency);
    const v = percent(raise.div(p).times(100));
    return {
      value: v,
      working: `${f(money(raise, currency))} ÷ ${f(money(p, currency))} = ${f(v)}`,
      inputs: [moneyRef("Amount raised", r.raise), moneyRef("Post-money valuation", { amount: p.toFixed(), currency, source: "calculated" })],
      assumptions: ["The full amount is new money for new shares.", "No convertible notes or SAFEs convert in this round."],
    };
  });

  /** Everything after the round, in percent. */
  const solve = () => {
    checkCapTable(holders);
    const { raise, post: p } = roundSize(r, currency);
    const investor = raise.div(p).times(100);
    const target = nonNegative(num(r.poolPct, "ESOP pool"), "ESOP pool");
    const poolNow = holders.filter((h) => h.kind === "pool").reduce((s, h) => s.plus(h.pct.value), new D(0));
    const others = new D(100).minus(poolNow);
    const keep = new D(100).minus(investor);
    // An existing pool bigger than the target is only diluted, never shrunk.
    let pool: Dec;
    if (r.poolMode === "post") pool = D.max(target, poolNow.times(keep).div(100));
    else pool = D.max(target, poolNow).times(keep).div(100);
    const left = keep.minus(pool);
    if (left.lt(0) || (left.isZero() && others.gt(0))) throw new EngineError("invalid", "The new investor and the pool together take the whole company");
    const scale = others.isZero() ? new D(0) : left.div(others);
    return { investor, pool, poolNow, scale, target };
  };

  const poolFormula =
    r.poolMode === "post"
      ? "ESOP pool as a share of the company after the round"
      : "ESOP pool before the round × (100% − new investor stake)";
  const pool = calc("pool-after", "ESOP pool after the round", poolFormula, () => {
    const s = solve();
    const v = percent(s.pool);
    return {
      value: v,
      working: s.pool.eq(s.target) && r.poolMode === "post" ? `Set to ${f(v)} of post-money` : `${f(percent(r.poolMode === "pre" ? D.max(s.target, s.poolNow) : s.poolNow))} × (100% − ${f(percent(s.investor))}) = ${f(v)}`,
      inputs: [percentRef("ESOP pool target", r.poolPct), ref("New investor stake", percent(s.investor)), ref("ESOP pool today", percent(s.poolNow), "entered")],
      assumptions: ["A pool that is already larger than the target is diluted, not reduced."],
    };
  });

  const afterFor = (id: string, label: string, held: Holder[]) =>
    calc(id, label, "Ownership today × (100% − new investor stake − ESOP pool after) ÷ (100% − ESOP pool today)", () => {
      if (!held.length) throw new EngineError("missing", "Mark which owner is you to see this");
      const s = solve();
      const now = held.reduce((t, h) => t.plus(h.pct.value), new D(0));
      const v = percent(now.times(s.scale));
      return {
        value: v,
        working: `${f(percent(now))} × (100% − ${f(percent(s.investor))} − ${f(percent(s.pool))}) ÷ (100% − ${f(percent(s.poolNow))}) = ${f(v)}`,
        inputs: [
          ref(`${label.replace(/ after the round$/, "")} today`, percent(now), held[0]!.pct.source),
          ref("New investor stake", percent(s.investor)),
          ref("ESOP pool after the round", percent(s.pool)),
          ref("ESOP pool today", percent(s.poolNow), "entered"),
        ],
        assumptions: ["Nobody sells shares and existing holders do not invest again.", "All existing holders are diluted in proportion."],
      };
    });

  return {
    postMoney: post,
    investorPct,
    pool,
    holders: holders.map((h) => ({ holder: h, after: h.kind === "pool" ? pool : afterFor(`after-${h.id}`, `${h.name} after the round`, [h]) })),
    mine: afterFor("my-ownership-after", "My ownership after the round", holders.filter((h) => h.me)),
  };
}

export const NO_PREFERENCES = "Ignores liquidation preferences. If investors hold them, founders can receive less than this, especially at lower exit values.";

export function exitProceeds(exitValue: MoneyInput, ownershipPct: NumInput, currency: Currency, futureDilutionPct?: NumInput): Calc {
  const diluted = futureDilutionPct && !new D(futureDilutionPct.value || 0).isZero();
  return calc("exit-proceeds", "Exit proceeds", diluted ? "Exit value × ownership × (100% − future dilution)" : "Exit value × ownership", () => {
    const e = nonNegative(amount(exitValue, "exit value", currency), "Exit value");
    const o = share(ownershipPct, "Ownership");
    const dil = diluted ? share(futureDilutionPct, "Future dilution") : new D(0);
    const v = money(e.times(o).div(100).times(new D(100).minus(dil)).div(100), currency);
    return {
      value: v,
      working: `${f(money(e, currency))} × ${f(percent(o))}${diluted ? ` × (100% − ${f(percent(dil))})` : ""} = ${f(v)}`,
      inputs: [moneyRef("Exit value", exitValue), percentRef("Ownership", ownershipPct), ...(diluted ? [percentRef("Future dilution", futureDilutionPct)] : [])],
      assumptions: [NO_PREFERENCES, "Before taxes, fees and debt repayment."],
    };
  });
}

export function share(n: NumInput, label: string): Dec {
  const v = nonNegative(num(n, label.toLowerCase()), label);
  if (v.gt(100)) throw new EngineError("invalid", `${label} cannot be above 100%`);
  return v;
}
