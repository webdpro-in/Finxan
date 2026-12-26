import { describe, expect, it } from "vitest";
import { CURRENCIES, D, changeCurrency, currenciesIn, currencyName, currencySize, currencySymbol, formatMoney, founderModel, investorModel, parseAmount, sampleFounder, sampleFounderPlan, sampleHoldings, sampleIn, sampleInvestorPlan, type Currency } from "../src";

const asOf = "2026-01-01", f = (v: string, c: Currency, s: "short" | "full" = "short") => formatMoney(new D(v), c, s);
describe("currencies", () => {
  it("covers the world, each with a name and a sign of its own", () => {
    expect(CURRENCIES.length).toBeGreaterThan(140);
    expect(new Set(CURRENCIES).size).toBe(CURRENCIES.length);
    expect(new Set(CURRENCIES.map(currencySymbol)).size).toBe(CURRENCIES.length);
    expect(CURRENCIES[0]).toBe("USD");
    expect(CURRENCIES.filter((c) => currencyName(c) === c)).toEqual([]);
  });
  it("writes each one its own way", () => {
    expect([f("2500000", "EUR"), f("450000", "GBP"), f("1500000000000", "IDR"), f("5000", "CHF"), f("12.5", "AUD"), f("-3000", "EUR")]).toEqual(["€2.5M", "£450K", "IDR\u00a01.5T", "CHF\u00a05K", "A$12.50", "−€3K"]);
    expect([f("87915.89", "JPY", "full"), f("1.2345", "KWD", "full"), f("6000000", "INR")]).toEqual(["¥87,916", "KWD\u00a01.235", "₹60 lakh"]);
  });
  it("reads what people type around the world", () => {
    const t: [string, string | null][] = [["€5,000", "5000"], ["5000 €", "5000"], ["1.234,56", "1234.56"], ["1.234.567", "1234567"], ["12,5", "12.5"], ["1 234 567,89", "1234567.89"], ["1 234 567", "1234567"], ["CHF 1'500", "1500"], ["500 EUR", "500"], ["A$2.5M", "2500000"], ["£1.2m", "1200000"], ["¥300,000", "300000"], ["2 trillion", "2000000000000"], ["1,2,3", null], ["usd 40k", "40000"], ["-£5", "-5"], ["1,23", "1.23"], ["1,234", "1234"]];
    for (const [s, v] of t) expect([s, parseAmount(s)]).toEqual([s, v]);
  });
  it("knows which currencies a sign could mean", () => {
    expect(currenciesIn("€500")).toEqual(["EUR"]);
    expect(currenciesIn("$500")).toEqual(expect.arrayContaining(["USD", "CAD", "AUD"]));
    expect(currenciesIn("Rs. 500")).toContain("INR");
    expect([currenciesIn("500"), currenciesIn("500 k")]).toEqual([[], []]);
  });
});

describe("changing a workspace's currency", () => {
  const founder = { role: "founder", currency: "USD" as Currency, data: sampleIn(sampleFounder(asOf), "USD"), plan: sampleIn(sampleFounderPlan, "USD"), scenarios: [{ id: "s", name: "Raise", plan: sampleIn(sampleFounderPlan, "USD") }] };
  it("sizes sample numbers without touching shares or months", () => {
    expect([founder.data.cash.amount, founder.data.cash.currency, founder.plan.raise, founder.plan.closeMonth]).toEqual(["300000", "USD", "1000000", "5"]);
    const yen = sampleIn(sampleFounder(asOf), "JPY");
    expect([yen.cash.amount, currencySize("JPY")]).toEqual(["30000000", 100]);
    for (const c of CURRENCIES) expect(founderModel(sampleIn(sampleFounder(asOf), c), sampleIn(sampleFounderPlan, c), c).ownershipAfter.value).toMatchObject({ kind: "percent" });
  });
  it("converts everything at the given rate, scenarios included, and leaves the original alone", () => {
    const before = JSON.stringify(founder), e = changeCurrency(founder, "EUR", { rate: "0.9", date: asOf });
    expect([e.currency, e.data.cash, e.plan.raise, e.scenarios[0]!.plan.preMoney, e.data.hires[0]!.monthlyCost.amount]).toEqual(["EUR", { amount: "270000", currency: "EUR", source: "entered" }, "900000", "3600000", "8100"]);
    expect(JSON.stringify(founder)).toBe(before);
    const lasts = (w: typeof founder) => { const v = founderModel(w.data, w.plan, w.currency).plan.runway.value; return v.kind === "months" ? new D(v.value).toFixed(20) : v; };
    expect(lasts(e)).toBe(lasts(founder));
    expect(e.plan.poolPct).toBe("10");
  });
  it("can keep the numbers and only fix the currency", () => expect(changeCurrency(founder, "GBP").data.cash).toMatchObject({ amount: "300000", currency: "GBP" }));
  it("needs a real rate and a date", () => {
    expect(() => changeCurrency(founder, "EUR", { rate: "0", date: asOf })).toThrow(/above zero/);
    expect(() => changeCurrency(founder, "EUR", { rate: "", date: asOf })).toThrow();
    expect(() => changeCurrency(founder, "EUR", { rate: "1", date: "" })).toThrow();
  });
  it("keeps an investor's real amounts and applies the rate on top", () => {
    const w = { role: "investor", currency: "USD" as Currency, data: { asOf, holdings: sampleIn(sampleHoldings(asOf), "USD") }, plan: sampleInvestorPlan }, e = changeCurrency(w, "EUR", { rate: "0.5", date: asOf });
    expect(e.data.holdings[0]).toMatchObject({ invested: { amount: "125000", currency: "USD" }, fx: { from: "USD", to: "EUR", rate: "0.5", date: asOf } });
    const total = (x: typeof w) => investorModel(x.data.holdings, x.plan, asOf, x.currency).invested.value as { amount: string };
    expect(new D(total(e).amount).times(2).eq(total(w).amount)).toBe(true);
    // And back again: the holdings are in dollars already, so no rate is needed.
    expect(changeCurrency(e, "USD", { rate: "2", date: asOf }).data.holdings[0]!.fx).toBeUndefined();
    expect(changeCurrency(e, "GBP", { rate: "0.8", date: asOf }).data.holdings[0]!.fx).toMatchObject({ from: "USD", to: "GBP", rate: "0.4" });
  });
});
