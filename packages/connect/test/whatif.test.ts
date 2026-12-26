import { NO_CHANGE, cashBack, decideFounder, decideOwner, founderChecks, founderModel, investorChecks, investorModel, neededExit, ownerChecks, ownerModel, raiseBy, sampleFounder, sampleFounderPlan, sampleHoldings, sampleIn, sampleInvestorPlan, sampleOwner } from "@finxan/engine";
import { describe, expect, it } from "vitest";
import { aiProvider, ask, systemPrompt, understand, whatIf, type RoleData } from "../src";

const asOf = "2026-01-01";
const founder = { role: "founder" as const, currency: "USD" as const, data: sampleIn(sampleFounder(asOf), "USD"), plan: sampleIn(sampleFounderPlan, "USD") };
const owner = { role: "owner" as const, currency: "USD" as const, data: sampleIn(sampleOwner(asOf), "USD"), plan: NO_CHANGE };
const investor = { role: "investor" as const, currency: "USD" as const, data: { asOf, holdings: sampleIn(sampleHoldings(asOf), "USD") }, plan: sampleInvestorPlan };
const plan = (t: string, w: RoleData) => { const h = understand(t, w); if (!h) return null; return Object.fromEntries(Object.entries(h.next.plan).filter(([k, v]) => (w.plan as unknown as Record<string, string>)[k] !== v)); };

describe("what-if questions without an AI", () => {
  it("understands founders", () => {
    const t: [string, object | null][] = [["What if I raise $2 million and hire three people?", { raise: "2000000", extraHires: "3" }], ["what if we raise two million dollars", { raise: "2000000" }], ["What if I raise 1.5M?", { raise: "1500000" }], ["what if I don't raise", { raise: "0", poolPct: "0" }], ["Can we hire twenty five engineers", { extraHires: "25" }], ["what if revenue grows 5 percent a month", { growthPct: "5" }], ["What if I raise half a million", { raise: "500000" }],
      ["How long will my cash last?", null], ["Raise 2 million and paint 3 walls", null], ["What is 7?", null]];
    for (const [q, p] of t) expect([q, plan(q, founder)]).toEqual([q, p]);
    expect(understand("cut costs by ten percent", founder)!.next.data).toMatchObject({ expenses: { amount: "40500", source: "assumed" } });
    expect(founder.data.expenses.amount).toBe("45000");
  });
  it("understands owners and investors", () => {
    const t: [string, RoleData, object | null][] = [["What if I raise prices 5%?", owner, { pricePct: "5" }], ["sales drop twenty percent", owner, { volumePct: "-20" }], ["can I buy a machine for $40,000", owner, { purchase: "40000" }], ["what if I borrow 50k", owner, { newLoan: "50000" }], ["what if they sell for 5x in 6 years", investor, { exitMultiple: "5", exitYears: "6" }], ["what if I lose half", investor, { lossPct: "50" }], ["they sell for ten times", investor, { exitMultiple: "10" }]];
    for (const [q, w, p] of t) expect([q, plan(q, w)]).toEqual([q, p]);
  });
  it("repeats what it understood and uses the engine's numbers", () => {
    const a = whatIf("What if I don't raise?", founder)!, r = founderModel(founder.data, { ...founder.plan, raise: "0", poolPct: "0" }, "USD");
    expect(a.text).toBe("If you didn’t raise, your cash would last 9 months, compared with 41.4 months in your plan. You would own 55%.");
    expect(a.calculations[0]!.value).toEqual(r.plan.runway.value);
  });
});

describe("decisions and checks", () => {
  const opt = (id: string, raise: string, preMoney: string) => ({ id, name: id, plan: { ...founder.plan, raise, preMoney } }), three = [opt("small", "500000", "3500000"), opt("mid", "1000000", "4000000"), opt("big", "1750000", "5000000")];
  it("finds the option that fits a founder's goal, and follows the goal", () => {
    const pick = (months: string, share: string, first: "cash" | "share") => decideFounder(founder.data, three, { months, share, first }, "USD");
    expect(pick("18", "0", "share").best?.id).toBe("small");
    expect(pick("30", "0", "share").best?.id).toBe("mid");
    expect(pick("18", "0", "cash").best?.id).toBe("big");
    const none = pick("60", "45", "cash");
    expect(none.best).toBeNull();
    expect(none.list.find((v) => v.id === "big")!.misses).toEqual(["share"]);
  });
  it("rules out an owner's plan that breaks the safety level", () => {
    const low = Number((ownerModel(owner.data, NO_CHANGE, "USD").cash.value as { amount: string }).amount), d = decideOwner(owner.data, [{ id: "ok", name: "ok", plan: NO_CHANGE }, { id: "spend", name: "spend", plan: { ...NO_CHANGE, purchase: String(low * 3), pricePct: "10" } }], { first: "profit" }, "USD");
    expect(d.best?.id).toBe("ok");
    expect(d.list[1]).toMatchObject({ id: "spend", misses: ["safety"] });
  });
  it("counts back six months from the day cash runs out", () => expect(raiseBy(founderModel(founder.data, founder.plan, "USD")).value).toEqual({ kind: "date", value: "2026-07-01" }));
  it("keeps cash back apart from estimates, and finds the exit a target needs", () => {
    const r = investorModel(investor.data.holdings, investor.plan, asOf, "USD"), n = neededExit(r, investor.plan, "3", "USD");
    expect(Number((cashBack(r).value as { value: string }).value)).toBeCloseTo(150 / 390, 6);
    // Selling at exactly that multiple reaches exactly the target.
    const at = investorModel(investor.data.holdings, { ...investor.plan, exitMultiple: (n.value as { value: string }).value }, asOf, "USD").exit.moic.value as { value: string };
    expect(Number(at.value)).toBeCloseTo(3, 9);
  });
  it("points out old values, concentration and losses, and says nothing when all is well", () => {
    const r = investorModel(investor.data.holdings, investor.plan, asOf, "USD");
    expect(investorChecks(r).map((c) => c.id)).toEqual(["stale", "top", "below"]);
    expect(founderChecks(founder.data, founder.plan, founderModel(founder.data, founder.plan, "USD"), "USD").map((c) => c.id)).toEqual(["raise-by", "no-round"]);
    const rich = { ...founder.data, expenses: { ...founder.data.expenses, amount: "1" }, hires: [] };
    expect(founderChecks(rich, { ...founder.plan, raise: "0" }, founderModel(rich, { ...founder.plan, raise: "0" }, "USD"), "USD")).toEqual([]);
    expect(ownerChecks({ ...owner.data, receivables: [] }, ownerModel({ ...owner.data, receivables: [] }, NO_CHANGE, "USD")).every((c) => c.id !== "late")).toBe(true);
  });
  it("lets the AI choose only through finxan's ranking, and never gives investors a buy or sell", async () => {
    const sent: any[] = [], w: RoleData = { ...founder, goal: { months: "30", share: "0", first: "share" }, options: three.map((o) => ({ ...o, name: "Secret Capital" })) };
    const a = await ask(aiProvider("openai"), "m", async (_a, b) => { sent.push(structuredClone(b)); return { status: 200, body: { choices: [{ message: sent.length === 1 ? { content: null, tool_calls: [{ id: "1", function: { name: "compare_options", arguments: '{"extra":[{"name":"No round","raise":"0","poolPct":"0"}]}' } }] } : { content: "Option 2 fits your goal best. Cash lasts 41.4 months and you keep 40.53%." } }] } }; }, w, "What should I do?");
    const out = JSON.parse(sent[1].messages.at(-1).content);
    expect(out.fits_best).toMatch(/Current plan|Option 2/);
    expect(out.ranked).toHaveLength(5);
    expect(a.unmatched).toEqual([]);
    expect(JSON.stringify(sent)).not.toContain("Secret Capital");
    expect(systemPrompt("investor")).toContain("Never tell them to buy, sell, hold");
    expect(systemPrompt("founder")).toContain("fits their goal best");
  });
});
