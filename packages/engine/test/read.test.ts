import { describe, expect, it } from "vitest";
import { NO_CHANGE, cashRead, compareRead, exitRead, founderModel, hiringRead, holdingsRead, investorModel, loansRead, modelExit, ownerModel, ownershipRead, perSale, pricingRead, profitRead, readText, roomToFall, sampleFounder, sampleFounderPlan, sampleHoldings, sampleIn, sampleInvestorPlan, sampleOwner, sampleOwnerPlan, type PageRead, type Read } from "../src";

const D0 = "2026-01-01", c = "USD" as const;
const fd = sampleIn(sampleFounder(D0), c), fp = sampleIn(sampleFounderPlan, c), od = sampleIn(sampleOwner(D0), c), op = sampleIn(sampleOwnerPlan, c), hs = sampleIn(sampleHoldings(D0), c);
const fr = founderModel(fd, fp, c), or = ownerModel(od, op, c), ir = investorModel(hs, sampleInvestorPlan, D0, c);
const exit = modelExit(hs[0]!, { amount: "63000000", currency: c, source: "assumed" }, "2030-01-01", { value: "20", source: "assumed" }, c);
const words = (r: Read[]) => r.map(readText);
const pages: Record<string, PageRead | Read[]> = { hiring: hiringRead(fd, fp, fr, c), ownership: ownershipRead(fr, fp, c), cash: cashRead(or, c), profit: profitRead(od, or, c, false), loans: loansRead(od, op, or, c), pricing: pricingRead(od, op, c), holdings: holdingsRead(ir), exit: exitRead(hs[0]!, exit.proceeds, "20", ir) };

describe("what each page means", () => {
  it.each(Object.entries(pages))("%s: every number opens to a formula and no sentence is broken", (_, p) => {
    const points = Array.isArray(p) ? p : p.points;
    expect(points.length).toBeGreaterThan(0);
    for (const r of points) {
      expect(readText(r)).not.toMatch(/undefined|NaN|Infinity|\{\d\}/);
      // A sentence with a digit in it that isn't a result would be a number finxan can't explain.
      expect(r.text.replace(/\{\d\}|(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}|(Raise|Cut) prices \d+%/g, "")).not.toMatch(/\d/);
      for (const x of r.calcs) { expect(x.value.kind).not.toBe("status"); expect(x.formula && x.working).toBeTruthy(); }
    }
  });
  it("checks the sums by hand", () => {
    expect(roomToFall(od, or).value).toMatchObject({ kind: "percent", value: expect.stringMatching(/^32\.29/) }); // (2400 − 1625) ÷ 2400
    expect(perSale(od, c).value).toEqual({ kind: "money", amount: "12", currency: c }); // 22.50 − 10.50
    expect(words(ownershipRead(fr, fp, c))[1]).toContain("$2.2M to $2.03M"); // 4M × 55%, 5M × 40.53%
    expect(words(exitRead(hs[0]!, exit.proceeds, "20", ir))[0]).toContain("$7.44M. That is 0.35x"); // 125,000 ÷ (2.1% × 80%)
    expect(pricingRead(od, NO_CHANGE, c).head).toContain("lose up to 205 sales"); // 2400 − 2195
    expect(hiringRead(fd, fp, fr, c).head).toContain("cost $15K a month and shorten today’s runway by 3.3 months");
  });
  it("follows the numbers when they change", () => {
    const bad = { ...od, price: { ...od.price, amount: "12" } }, r = ownerModel(bad, NO_CHANGE, c);
    expect(words(profitRead(bad, r, c, false))[0]).toContain("costs are higher than your sales");
    const loan = { ...NO_CHANGE, newLoan: "100000" }, l = loansRead(od, loan, ownerModel(od, loan, c), c);
    expect(readText(l.points[0]!)).toBe("You pay back $113K in total. $12.98K of that is interest.".replace("$113K", readText({ text: "{0}", calcs: [l.points[0]!.calcs[0]!] })));
    expect(pricingRead(od, { ...NO_CHANGE, pricePct: "-10" }, c).head).toMatch(/^Cut prices 10%/);
    expect(hiringRead({ ...fd, hires: [] }, fp, fr, c)).toEqual({ head: null, points: [] });
    expect(ownershipRead(founderModel(fd, { ...fp, raise: "0", poolPct: "0" }, c), fp, c)[0]!.id).toBe("no-round");
    expect(profitRead(od, or, c, true).map((x) => x.id)).toEqual(["margin"]);
  });
  it("compares saved scenarios without calling a tie a win", () => {
    const col = (name: string, raise: string) => { const r = founderModel(fd, { ...fp, raise, poolPct: raise === "0" ? "0" : fp.poolPct }, c); return { name, results: [r.plan.runway, r.plan.cashOut, r.ownershipAfter] }; };
    expect(compareRead("founder", [col("A", "1000000"), col("B", "0")]).head).toBe("“A” makes your cash last longest.");
    expect(compareRead("founder", [col("A", "0"), col("B", "0")]).head).toBeNull();
    expect(compareRead("founder", [col("A", "0")]).points).toEqual([]);
  });
  it("shows nothing instead of guessing when numbers are missing", () => {
    const empty = { ...od, price: { ...od.price, amount: "" }, units: { ...od.units, value: "" } }, r = ownerModel(empty, NO_CHANGE, c);
    expect(profitRead(empty, r, c, false)).toEqual([]);
    expect(cashRead(r, c)).toEqual([]);
  });
});
