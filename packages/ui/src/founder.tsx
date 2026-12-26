"use client";
import { currencySize, formatMoney, formatValue, D, type Calc, type Currency, type FounderData, type FounderResult, type FounderScenario } from "@finxan/engine";
import { Slider } from "./basics";
import { OwnershipBars, type Slice } from "./charts";

const short = (c: Currency) => (v: string) => formatMoney(new D(v || 0), c);
/** Slider limits. People can still type any amount. */
export function rangeFor(c: Currency) {
  if (c === "INR") return { raise: 100_000_000, pre: 400_000_000, step: 1_000_000, hire: 500_000, exit: 5_000_000_000 };
  const k = currencySize(c);
  return { raise: 10_000_000 * k, pre: 40_000_000 * k, step: 100_000 * k, hire: 25_000 * k, exit: 500_000_000 * k };
}

/** The five founder what-if sliders. The app and the website demo share this. */
export function FounderSliders({ plan, onChange, currency }: { plan: FounderScenario; onChange: (p: FounderScenario) => void; currency: Currency }) {
  const set = (k: keyof FounderScenario) => (v: string) => onChange({ ...plan, [k]: v });
  const r = rangeFor(currency), money = short(currency);
  return (
    <div className="space-y-4">
      <Slider label="Revenue growth" value={plan.growthPct} onChange={set("growthPct")} min={-10} max={30} step={0.5} format={(v) => `${v.replace("-", "−")}% a month`} />
      <Slider label="Extra hires now" value={plan.extraHires} onChange={set("extraHires")} min={0} max={15} step={1} format={(v) => (+v ? `${v} at ${money(plan.hireCost)}/mo` : "None")} />
      <Slider label="Raise amount" value={plan.raise} onChange={set("raise")} min={0} max={r.raise} step={r.step} format={(v) => (+v ? money(v) : "No round")} exact currency={currency} />
      <Slider label="Pre-money valuation" value={plan.preMoney} onChange={set("preMoney")} min={r.step * 5} max={r.pre} step={r.step * 5} format={money} exact currency={currency} />
      <Slider label="ESOP pool" value={plan.poolPct} onChange={set("poolPct")} min={0} max={25} step={0.5} format={(v) => `${v}%`} hint={plan.poolMode === "post" ? "Share of the company after the round" : "Share of the company before the round"} />
    </div>
  );
}

const pctCalc = (id: string, name: string, pct: string, source: "entered" | "assumed" | "connected" | "imported" | "calculated"): Calc => {
  const value = { kind: "percent" as const, value: pct || "0" };
  return { id: `now-${id}`, label: `${name} today`, value, formula: "Share entered in your ownership table", working: formatValue(value), inputs: [{ label: name, value, source }], assumptions: [] };
};
/** Colour follows the owner: you are always blue, the new investor orange, the pool green. */
export function ownershipSlices(data: FounderData, r: FounderResult): Slice[] {
  let other = 0;
  const list: Slice[] = data.holders.map((h) => ({
    id: h.me ? "me" : h.id, name: h.name, now: pctCalc(h.id, h.name, h.pct.value, h.pct.source), after: r.round?.holders.find((x) => x.holder.id === h.id)?.after ?? null,
    color: h.me ? "var(--c-blue)" : h.kind === "pool" ? "var(--c-green)" : other++ % 2 ? "var(--c-pale)" : "var(--c-gray)",
  }));
  if (r.round) {
    list.push({ id: "new", name: "New investor", now: null, after: r.round.investorPct, color: "var(--c-orange)" });
    if (!data.holders.some((h) => h.kind === "pool")) list.push({ id: "pool", name: "ESOP pool", now: null, after: r.round.pool, color: "var(--c-green)" });
  }
  // Keep blue or grey between orange and green, all the way round.
  const rank = (x: Slice) => (x.color === "var(--c-orange)" ? 0 : x.id === "me" ? 1 : x.color === "var(--c-green)" ? 2 : 3);
  return list.sort((a, b) => rank(a) - rank(b));
}
export const FounderOwnership = ({ data, result }: { data: FounderData; result: FounderResult }) => <OwnershipBars slices={ownershipSlices(data, result)} hasRound={!!result.round} />;

/** One sentence that answers "what does this decision do?" */
export function founderHeadline(r: FounderResult): string {
  const v = r.plan.runway.value, t = r.today.runway.value;
  if (v.kind === "status") {
    if (v.code === "missing" || v.code === "invalid") return v.text;
    return v.code === "beyond-horizon" ? "With this plan, cash lasts more than 10 years." : "With this plan, cash doesn’t run out.";
  }
  if (v.kind !== "months") return "";
  const until = `With this plan, cash lasts until ${formatValue(r.plan.cashOut.value)}`;
  if (t.kind !== "months") return `${until}. At today’s pace it doesn’t run out.`;
  const diff = new D(v.value).minus(t.value);
  const size = formatValue({ kind: "months", value: diff.abs().toFixed() });
  return diff.abs().lt("0.05") ? `${until}, the same as today’s pace.` : `${until}, ${size} ${diff.gt(0) ? "longer" : "sooner"} than today’s pace.`;
}
