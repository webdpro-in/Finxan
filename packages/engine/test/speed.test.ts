import { expect, it } from "vitest";
import { founderModel, investorModel, ownerModel, sampleFounder, sampleFounderPlan, sampleHoldings, sampleInvestorPlan, sampleOwner, sampleOwnerPlan } from "../src";

const d = "2026-01-01";
/** Best of several runs, so other work on the machine does not decide the result. */
const best = (run: (i: number) => unknown) => Math.min(...Array.from({ length: 12 }, (_, i) => { const t = performance.now(); run(i); return performance.now() - t; }));

it.each([
  ["founder", (i: number) => founderModel(sampleFounder(d), { ...sampleFounderPlan, growthPct: String(i) }, "INR")],
  ["owner", (i: number) => ownerModel(sampleOwner(d), { ...sampleOwnerPlan, newLoan: String(1e5 * i) }, "INR")],
  ["investor", (i: number) => investorModel(sampleHoldings(d), { ...sampleInvestorPlan, dilutionPct: String(i) }, d, "INR")],
])("%s results recompute within one 16 ms frame", (name, run) => {
  const ms = best(run);
  console.log(`${name}: ${ms.toFixed(1)} ms`);
  expect(ms).toBeLessThan(16);
});
