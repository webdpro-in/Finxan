import { describe, expect, it } from "vitest";
import {
  D, addFractionalMonths, addMonths, breakEvenUnits, cashResult, convert, emi, exitProceeds, forecast, formatMoney, formatValue, founderModel, hireImpact, holdingModel,
  investorModel, irr, loanSchedule, moic, monthIndex, netBurn, ownerModel, parseAmount, paymentMonth, pricedRound, runway, sampleFounder, sampleFounderPlan, sampleHoldings,
  sampleInvestorPlan, sampleOwner, sampleOwnerPlan, totalInterest, unitsToKeepProfit, yearsBetween, NO_CHANGE,
  type Calc, type CashPlan, type Holder, type MoneyInput, type NumInput, type PaymentRecord,
} from "../src";

const inr = (amount: string): MoneyInput => ({ amount, currency: "INR", source: "entered" });
const usd = (amount: string): MoneyInput => ({ amount, currency: "USD", source: "entered" });
const n = (value: string): NumInput => ({ value, source: "entered" });
const val = (c: Calc) => ("value" in c.value ? c.value.value : "amount" in c.value ? c.value.amount : c.value.code);
const round = (c: Calc, p = 2) => new D(val(c)).toFixed(p);
const asOf = "2026-01-01";
const solo: Holder[] = [{ id: "f", name: "Founder", kind: "founder", me: true, pct: n("100") }];
const plan = (o: Partial<CashPlan> = {}): CashPlan => ({ asOf, currency: "INR", cash: inr("6000000"), revenue: inr("0"), expenses: inr("500000"), growthPct: n("0"), events: [], ...o });

describe("required results", () => {
  it("60 lakh cash at 5 lakh a month lasts 12 months, by formula and by simulation", () => {
    expect(val(runway(inr("6000000"), inr("500000"), "INR"))).toBe("12");
    const r = cashResult(plan());
    expect(val(r.runway)).toBe("12");
    expect(val(r.cashOut)).toBe("2027-01-01");
  });
  it("2 crore at 8 crore pre-money gives the investor 20%", () => {
    const r = pricedRound({ raise: inr("20000000"), preMoney: inr("80000000"), poolPct: n("0"), poolMode: "post" }, solo, "INR");
    expect(val(r.investorPct)).toBe("20");
    expect(val(r.postMoney)).toBe("100000000");
    expect(val(r.mine)).toBe("80");
  });
  it("same round with a 10% post-money pool leaves a sole founder 70%", () => {
    const r = pricedRound({ raise: inr("20000000"), preMoney: inr("80000000"), poolPct: n("10"), poolMode: "post" }, solo, "INR");
    expect(val(r.mine)).toBe("70");
    expect(val(r.pool)).toBe("10");
  });
  it("10 lakh at 10% for 12 months has an EMI of 87,915.89", () => {
    expect(val(emi(inr("1000000"), n("10"), n("12"), "INR"))).toBe("87915.89");
  });
  it("10 lakh to 30 lakh in 5 years is 3x and 24.57% IRR", () => {
    expect(val(moic(new D("1000000"), new D("3000000"), "INR"))).toBe("3");
    expect(round(irr([{ date: "2020-01-01", amount: "-1000000" }, { date: "2025-01-01", amount: "3000000" }], "INR"))).toBe("24.57");
  });
});

describe("cash", () => {
  it.each([["500000", "500000"], ["600000", "500000"], ["0", "0"]])("revenue %s, expenses %s: not burning, never infinity", (r, e) => {
    const c = cashResult(plan({ revenue: inr(r), expenses: inr(e) }));
    expect(formatValue(c.runway.value)).toBe("Not burning cash");
    expect(formatValue(c.cashOut.value)).toBe("Not burning cash");
    expect(formatValue(netBurn(inr(r), inr(e), "INR").value)).toBe("Not burning cash");
  });
  it("zero or negative burn in the plain formula is not burning", () => {
    expect(val(runway(inr("100"), inr("0"), "INR"))).toBe("not-burning");
    expect(val(runway(inr("100"), inr("-5"), "INR"))).toBe("not-burning");
  });
  it("zero and negative cash give zero months", () => {
    expect(val(cashResult(plan({ cash: inr("0") })).runway)).toBe("0");
    expect(val(cashResult(plan({ cash: inr("-100") })).runway)).toBe("0");
  });
  it("missing and malformed inputs are named", () => {
    const c = cashResult(plan({ cash: inr("") }));
    expect(formatValue(c.runway.value)).toBe("Add cash to see this");
    expect(formatValue(c.netBurn.value)).toBe("Add cash to see this");
    expect(val(cashResult(plan({ cash: inr("abc") })).runway)).toBe("invalid");
    expect(val(cashResult(plan({ expenses: inr("-1") })).runway)).toBe("invalid");
    expect(val(cashResult(plan({ cash: inr("1e5") })).runway)).toBe("invalid");
  });
  it("very large inputs stay exact", () => {
    expect(val(runway(inr("120000000000000000000000000001"), inr("10000000000000000000000000000"), "INR"))).toMatch(/^12\.0{20,}/);
    expect(val(netBurn(inr("0.1"), inr("0.3"), "INR"))).toBe("0.2");
  });
  it("counts a hire from its start month", () => {
    // Months 1-2 burn 5 lakh, then 6 lakh: 50 lakh left / 6 = 8.33 more months.
    const c = cashResult(plan({ events: [{ month: 3, label: "Engineer", kind: "hire", monthlyCost: inr("100000") }] }));
    expect(round(c.runway)).toBe("10.33");
    expect(val(c.netBurn)).toBe("500000");
  });
  it("adds a round when it closes, but not after cash has already run out", () => {
    const at = (month: number) => cashResult(plan({ events: [{ month, label: "Round", kind: "round", once: inr("6000000") }] }));
    expect(val(at(6).runway)).toBe("24");
    expect(val(at(13).runway)).toBe("12");
    expect(val(at(20).runway)).toBe("12");
  });
  it("spends a round that arrives in the month cash would run out", () => {
    const c = cashResult(plan({ cash: inr("250000"), events: [{ month: 1, label: "Round", kind: "round", once: inr("100000") }] }));
    expect(val(c.runway)).toBe("0.7");
  });
  it("growth can remove the cash-out date", () => {
    const c = cashResult(plan({ revenue: inr("400000"), growthPct: n("10") }));
    expect(val(c.runway)).toBe("never-runs-out");
    expect(c.turnsPositive).toBe(4);
    // Break-even that would come after cash is gone is not reported.
    expect(cashResult(plan({ cash: inr("100000"), revenue: inr("400000"), growthPct: n("1") })).turnsPositive).toBeNull();
  });
  it("tiny burn is capped at ten years", () => {
    expect(val(cashResult(plan({ expenses: inr("1") })).runway)).toBe("beyond-horizon");
  });
  it("every month balances: opening + in − out = closing", () => {
    const d = sampleFounder(asOf);
    const rows = founderModel(d, sampleFounderPlan, "INR").plan.months;
    rows.forEach((r, i) => {
      expect(new D(r.opening).plus(r.moneyIn).minus(r.moneyOut).eq(r.closing)).toBe(true);
      if (i) expect(r.opening).toBe(rows[i - 1]!.closing);
    });
  });
  it("refuses to mix currencies", () => {
    expect(formatValue(netBurn(usd("5"), inr("9"), "INR").value)).toMatch(/USD.*INR/);
    expect(() => forecast(plan({ cash: usd("1") }), 1)).toThrow(/USD/);
  });
});

describe("equity", () => {
  const team: Holder[] = [
    { id: "a", name: "A", kind: "founder", me: true, pct: n("55") }, { id: "b", name: "B", kind: "founder", pct: n("35") },
    { id: "c", name: "Angels", kind: "investor", pct: n("5") }, { id: "p", name: "Pool", kind: "pool", pct: n("5") },
  ];
  const run = (poolPct: string, poolMode: "pre" | "post", holders = team, raise = "20000000") => pricedRound({ raise: inr(raise), preMoney: inr("80000000"), poolPct: n(poolPct), poolMode }, holders, "INR");
  it("a pre-money pool is diluted by the investor too", () => {
    const r = run("10", "pre", solo);
    expect([val(r.mine), val(r.pool), val(r.investorPct)]).toEqual(["72", "8", "20"]);
  });
  it.each([["10", "post"], ["10", "pre"], ["0", "post"], ["0", "pre"], ["2", "post"]] as const)("pool %s %s: everyone adds up to 100%", (p, mode) => {
    const r = run(p, mode);
    const total = r.holders.reduce((s, h) => s.plus(val(h.after)), new D(val(r.investorPct)));
    expect(total.toFixed(20)).toBe(new D(100).toFixed(20));
  });
  it("an existing pool above the target is diluted, not cut", () => expect(val(run("2", "post").pool)).toBe("4"));
  it("rejects bad cap tables and impossible rounds", () => {
    expect(formatValue(run("10", "post", [{ ...solo[0]!, pct: n("90") }]).mine.value)).toMatch(/90%, not 100%/);
    expect(val(run("80", "post", solo).mine)).toBe("invalid");
    expect(val(pricedRound({ raise: inr("1"), preMoney: inr("0"), poolPct: n("0"), poolMode: "post" }, solo, "INR").investorPct)).toBe("invalid");
    expect(val(pricedRound({ raise: inr("1"), preMoney: inr(""), poolPct: n("0"), poolMode: "post" }, solo, "INR").investorPct)).toBe("missing");
    expect(val(run("0", "post", []).mine)).toBe("missing");
  });
  it("raising zero changes nothing", () => expect(val(run("0", "post", solo, "0").mine)).toBe("100"));
  it("exit proceeds state that preferences are ignored", () => {
    const c = exitProceeds(inr("1000000000"), n("70"), "INR");
    expect(val(c)).toBe("700000000");
    expect(c.assumptions.join()).toMatch(/liquidation preferences/);
    expect(val(exitProceeds(inr("1000"), n("50"), "INR", n("20")))).toBe("400");
    expect(val(exitProceeds(inr("1000"), n("101"), "INR"))).toBe("invalid");
  });
});

describe("business", () => {
  it("break-even rounds up and rejects a loss per sale", () => {
    expect(val(breakEvenUnits(inr("100000"), inr("450"), inr("210"), "INR"))).toBe("417");
    expect(val(breakEvenUnits(inr("100000"), inr("200"), inr("210"), "INR"))).toBe("invalid");
    expect(val(breakEvenUnits(inr("0"), inr("450"), inr("210"), "INR"))).toBe("0");
  });
  it("loan edge cases", () => {
    expect(val(emi(inr("120000"), n("0"), n("12"), "INR"))).toBe("10000");
    expect(val(emi(inr("0"), n("10"), n("12"), "INR"))).toBe("0");
    expect(val(emi(inr("1000"), n("10"), n("0"), "INR"))).toBe("invalid");
    expect(val(emi(inr("1000"), n("10"), n("1.5"), "INR"))).toBe("invalid");
    expect(val(emi(inr("-1000"), n("10"), n("12"), "INR"))).toBe("invalid");
    expect(val(emi(inr("1000"), n(""), n("12"), "INR"))).toBe("missing");
  });
  it("the schedule repays exactly the loan", () => {
    const rows = loanSchedule(inr("1000000"), n("10"), n("12"), "INR");
    expect(rows.reduce((s, r) => s.plus(r.principal), new D(0)).toFixed()).toBe("1000000");
    expect(rows[11]!.balance).toBe("0");
    expect(new D(rows[11]!.payment).minus("87915.89").abs().lt("0.1")).toBe(true);
    expect(round(totalInterest(inr("1000000"), n("10"), n("12"), "INR"), 0)).toBe("54991");
  });
  it("sales needed after a price change", () => {
    expect(val(unitsToKeepProfit(inr("100"), inr("110"), inr("60"), n("1000"), "INR"))).toBe("800");
    expect(val(unitsToKeepProfit(inr("100"), inr("50"), inr("60"), n("1000"), "INR"))).toBe("invalid");
  });
  it("owner model: profit, EMI on cash only, and the affordability cushion", () => {
    const d = { ...sampleOwner(asOf), receivables: [], payables: [] };
    const r = ownerModel(d, NO_CHANGE, "INR");
    expect(val(r.today.revenue)).toBe("1080000");
    // 504000 goods + 390000 fixed + 620000 × 11.5% ÷ 12 interest
    expect(round(r.today.expenses)).toBe("899941.67");
    expect(r.today.months[0]!.closing).toBe(new D("850000").plus("1080000").minus("504000").minus("390000").minus("35000").toFixed());
    const buy = ownerModel(d, { ...NO_CHANGE, purchase: "500000" }, "INR");
    expect(val(buy.plan.lowest)).toBe("501000");
    expect(val(buy.cushion)).toBe("101000");
    expect(val(buy.plan.profit)).toBe(val(r.today.profit));
    const loan = ownerModel(d, { ...NO_CHANGE, newLoan: "1000000", loanRatePct: "10", loanMonths: "12" }, "INR");
    expect(val(loan.newEmi!)).toBe("87915.89");
    expect(loan.plan.months[0]!.closing).toBe(new D("1001000").plus("1000000").minus("87915.89").toFixed());
  });
  it("sample owner plan works end to end", () => {
    const r = ownerModel(sampleOwner(asOf), sampleOwnerPlan, "INR");
    expect(r.cushion.value.kind).toBe("money");
  });
  it("no revenue means no margin, not NaN", () => {
    const r = ownerModel({ ...sampleOwner(asOf), units: n("0") }, NO_CHANGE, "INR");
    expect(val(r.today.margin)).toBe("invalid");
  });
});

describe("investor", () => {
  it("values, splits estimated from realised, and totals", () => {
    const r = investorModel(sampleHoldings(asOf), sampleInvestorPlan, asOf, "INR");
    expect(val(r.invested)).toBe("7800000");
    expect(val(r.estimated)).toBe("12480000");
    expect(val(r.realised)).toBe("3000000");
    expect(val(r.value)).toBe("15480000");
    expect(val(r.count)).toBe("3");
    expect(new D(val(r.exit.proceeds)).toFixed()).toBe(new D("12480000").times("2.4").plus("3000000").toFixed());
    expect(r.irr.value.kind).toBe("percent");
  });
  it("a write-off is a 100% loss", () => {
    const h = holdingModel(sampleHoldings(asOf)[4]!, asOf, "INR");
    expect([val(h.moic), val(h.irr)]).toEqual(["0", "-100"]);
  });
  it("needs a rate and date to convert, and shows them", () => {
    const h = { ...sampleHoldings(asOf)[0]!, invested: usd("10000"), valuation: usd("5000000"), ownershipPct: n("1") };
    expect(formatValue(holdingModel(h, asOf, "INR").value.value)).toMatch(/USD to INR rate/);
    const ok = holdingModel({ ...h, fx: { from: "USD", to: "INR", rate: "80", date: "2025-12-31" } }, asOf, "INR");
    expect(val(ok.value)).toBe("4000000");
    expect(ok.value.inputs.map((i) => i.label).join()).toContain("2025-12-31");
    expect(investorModel([h], sampleInvestorPlan, asOf, "INR").excluded).toEqual(["Example Logistics"]);
  });
  it("no holdings and very new holdings are explained", () => {
    expect(val(investorModel([], sampleInvestorPlan, asOf, "INR").moic)).toBe("missing");
    expect(val(irr([{ date: asOf, amount: "-100" }, { date: "2026-01-20", amount: "120" }], "INR"))).toBe("too-early");
  });
  it("solves IRR with several payments and extreme results", () => {
    const x = irr([{ date: "2020-01-01", amount: "-100" }, { date: "2021-01-01", amount: "-100" }, { date: "2022-01-01", amount: "231" }], "INR");
    // 100(1+r)^2 + 100(1+r) = 231 at exactly 10%.
    expect(round(x, 4)).toBe("10.0000");
    expect(new D(val(irr([{ date: "2020-01-01", amount: "-1" }, { date: "2021-01-01", amount: "1000" }], "INR"))).toFixed(1)).toBe("99900.0");
  });
});

describe("founder model", () => {
  const d = sampleFounder(asOf);
  it("today's pace ignores the plan", () => {
    const r = founderModel(d, sampleFounderPlan, "INR");
    expect(val(r.today.runway)).toBe("12");
    expect(val(r.ownershipNow)).toBe("55");
    expect(round(r.ownershipAfter)).toBe("40.53"); // 55 × 70 ÷ 95
  });
  it("no round leaves ownership alone", () => {
    const r = founderModel(d, { ...sampleFounderPlan, raise: "0", poolPct: "5" }, "INR");
    expect(r.round).toBeNull();
    expect(val(r.ownershipAfter)).toBe("55");
  });
  it("one hire on its own", () => {
    const h = hireImpact(d, { id: "x", role: "X", monthlyCost: inr("100000"), count: 1, startMonth: 1 }, "INR");
    expect(val(h.runway)).toBe("10");
    expect(val(h.change)).toBe("-2");
    expect(val(h.yearly)).toBe("1200000");
  });
});

describe("every result can be explained", () => {
  it("has a formula, working, and labelled inputs", () => {
    const f = founderModel(sampleFounder(asOf), sampleFounderPlan, "INR");
    const o = ownerModel(sampleOwner(asOf), { ...sampleOwnerPlan, newLoan: "100000" }, "INR");
    const i = investorModel(sampleHoldings(asOf), sampleInvestorPlan, asOf, "INR");
    const all: Calc[] = [];
    const walk = (x: unknown) => {
      if (!x || typeof x !== "object") return;
      if ("formula" in x && "working" in x) all.push(x as Calc);
      else Object.values(x).forEach(walk);
    };
    [f, o, i].forEach(walk);
    expect(all.length).toBeGreaterThan(40);
    for (const c of all) {
      expect(c.formula, c.id).not.toBe("");
      expect(c.working, c.id).not.toBe("");
      expect(c.inputs.length, c.id).toBeGreaterThan(0);
      expect(JSON.stringify(c)).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe("dates, money and text", () => {
  it("clamps month ends and handles leap years", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-01-15", -2)).toBe("2025-11-15");
    expect(addFractionalMonths("2026-01-01", new D("10.5"))).toBe("2026-11-16");
    expect(yearsBetween("2020-01-01", "2025-01-01").toFixed()).toBe("5");
    expect(monthIndex("2026-01-15", "2026-02-14")).toBe(1);
    expect(monthIndex("2026-01-15", "2026-02-15")).toBe(2);
    expect(monthIndex("2026-01-15", "2025-06-01")).toBe(1);
    expect(() => addMonths("2026-02-30", 1)).toThrow();
  });
  it("formats lakh, crore and dollars", () => {
    const m = (s: string, c: "INR" | "USD" = "INR") => formatMoney(new D(s), c);
    expect([m("6000000"), m("25000000"), m("99999"), m("9999999"), m("0"), m("-500000"), m("45.5")]).toEqual(["₹60 lakh", "₹2.5 cr", "₹99,999", "₹1 cr", "₹0", "−₹5 lakh", "₹45.50"]);
    expect([m("1250000", "USD"), m("450000", "USD"), m("999999", "USD"), m("12", "USD")]).toEqual(["$1.25M", "$450K", "$1M", "$12"]);
    expect(formatMoney(new D("12345678.9"), "INR", "full")).toBe("₹1,23,45,678.90");
    expect(formatMoney(new D("12345678.9"), "USD", "full")).toBe("$12,345,678.90");
  });
  it("reads amounts the way people type them", () => {
    expect(["60 lakh", "₹2.5 cr", "1,20,000", "$1.2M", "-5L", "0.5", ".5 cr", "Rs. 500"].map(parseAmount)).toEqual(["6000000", "25000000", "120000", "1200000", "-500000", "0.5", "5000000", "500"]);
    expect(["", "abc", "5 zz", "1.2.3", "5-3"].map(parseAmount)).toEqual([null, null, null, null, null]);
  });
  it("converts only with a matching rate and date", () => {
    expect(convert(new D(10), "USD", "INR", { from: "USD", to: "INR", rate: "83.5", date: asOf }).toFixed()).toBe("835");
    expect(() => convert(new D(10), "USD", "INR", undefined)).toThrow(/rate/);
    expect(() => convert(new D(10), "USD", "INR", { from: "INR", to: "USD", rate: "1", date: asOf })).toThrow();
  });
  it("monthly payments never mix currencies", () => {
    const r = (id: string, kind: PaymentRecord["kind"], amount: string, currency = "INR", date = "2026-01-05"): PaymentRecord => ({ provider: "stripe", id, kind, amount, fee: "2", currency, date });
    const p = paymentMonth([r("1", "payment", "100"), r("2", "refund", "30"), r("3", "payment", "999", "EUR"), r("4", "payment", "50", "INR", "2026-02-01")], "2026-01", "INR", "connected");
    expect(val(p.revenue)).toBe("70");
    expect([val(p.average), p.sales]).toEqual(["70", 1]);
    expect(p.skippedOtherCurrency).toBe(1);
    expect(p.fees).toMatchObject({ amount: "4" });
  });
});
