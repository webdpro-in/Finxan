import type { FounderData, FounderScenario } from "./founder";
import type { InvestorScenario, Holding } from "./investor";
import { addMonths } from "./dates";
import type { OwnerData, OwnerScenario } from "./owner";
import type { MoneyInput, NumInput, Source } from "./types";

/** Invented numbers for trying the app. The UI labels every workspace that uses them. */
const inr = (amount: string, source: Source = "entered"): MoneyInput => ({ amount, currency: "INR", source });
const n = (value: string, source: Source = "entered"): NumInput => ({ value, source });

export const sampleFounder = (asOf: string): FounderData => ({
  asOf,
  cash: inr("6000000"),
  revenue: inr("400000"),
  expenses: inr("900000"),
  holders: [
    { id: "me", name: "You", kind: "founder", me: true, pct: n("55") },
    { id: "co", name: "Co-founder", kind: "founder", pct: n("35") },
    { id: "angel", name: "Angel investors", kind: "investor", pct: n("5") },
    { id: "pool", name: "ESOP pool", kind: "pool", pct: n("5") },
  ],
  hires: [
    { id: "h1", role: "Senior engineer", monthlyCost: inr("180000", "assumed"), count: 1, startMonth: 3 },
    { id: "h2", role: "Sales lead", monthlyCost: inr("120000", "assumed"), count: 1, startMonth: 6 },
  ],
});
export const sampleFounderPlan: FounderScenario = {
  growthPct: "1.5", extraHires: "0", hireCost: "100000", raise: "20000000", preMoney: "80000000", closeMonth: "5", poolPct: "10", poolMode: "post", exitValue: "1000000000",
};

export const sampleOwner = (asOf: string): OwnerData => ({
  asOf,
  cash: inr("850000"),
  price: inr("450"),
  units: n("2400"),
  unitCost: inr("210"),
  fixedCosts: inr("390000"),
  safety: inr("400000", "assumed"),
  loans: [{ id: "l1", name: "Oven loan", balance: inr("620000"), ratePct: n("11.5"), emi: inr("35000"), monthsLeft: n("20"), nextDue: addMonths(asOf, 1).slice(0, 8) + "05" }],
  receivables: [
    { id: "r1", party: "Lotus Cafe", amount: inr("64000"), due: addMonths(asOf, 0) },
    { id: "r2", party: "Wedding order", amount: inr("145000"), due: addMonths(asOf, 1) },
  ],
  payables: [
    { id: "p1", party: "Flour supplier", amount: inr("88000"), due: addMonths(asOf, 0) },
    { id: "p2", party: "Fridge repair", amount: inr("36000"), due: addMonths(asOf, 1) },
  ],
});
export const sampleOwnerPlan: OwnerScenario = { pricePct: "0", volumePct: "0", costPct: "0", purchase: "500000", newLoan: "0", loanRatePct: "12", loanMonths: "24", hireCost: "0" };

export const sampleHoldings = (asOf: string): Holding[] => {
  const ago = (m: number) => addMonths(asOf, -m);
  const base = { status: "estimated" as const };
  return [
    { ...base, id: "a", company: "Example Logistics", invested: inr("2500000"), date: ago(46), ownershipPct: n("2.1"), valuation: inr("420000000"), valuationDate: ago(7) },
    { ...base, id: "b", company: "Example Health", invested: inr("1500000"), date: ago(31), ownershipPct: n("1.5"), valuation: inr("160000000"), valuationDate: ago(14) },
    { ...base, id: "c", company: "Example Learning", invested: inr("2000000"), date: ago(38), ownershipPct: n("1.8"), valuation: inr("70000000"), valuationDate: ago(26) },
    { ...base, id: "d", company: "Example Payments", invested: inr("1000000"), date: ago(60), ownershipPct: n("0"), valuation: inr("0"), valuationDate: ago(12), status: "realised", proceeds: inr("3000000"), proceedsDate: ago(5) },
    { ...base, id: "e", company: "Example Foods", invested: inr("800000"), date: ago(52), ownershipPct: n("0"), valuation: inr("0"), valuationDate: ago(20), status: "realised", proceeds: inr("0"), proceedsDate: ago(18) },
  ];
};
export const sampleInvestorPlan: InvestorScenario = { exitMultiple: "3", exitYears: "4", dilutionPct: "20", lossPct: "0" };
