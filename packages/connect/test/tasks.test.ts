import { NO_CHANGE, sampleFounder, sampleFounderPlan, sampleHoldings, sampleIn, sampleInvestorPlan, sampleOwner } from "@finxan/engine";
import { describe, expect, it } from "vitest";
import { aiProvider, applyOps, ask, currencyWord, describe as rows, details, editTools, prepare, speakable, toolsFor, type RoleData } from "../src";

const asOf = "2026-01-01", id = () => "new";
const founder: RoleData = { role: "founder", currency: "USD", data: sampleIn(sampleFounder(asOf), "USD"), plan: sampleIn(sampleFounderPlan, "USD") };
const owner: RoleData = { role: "owner", currency: "EUR", data: sampleIn(sampleOwner(asOf), "EUR"), plan: NO_CHANGE };
const investor: RoleData = { role: "investor", currency: "GBP", data: { asOf, holdings: sampleIn(sampleHoldings(asOf), "GBP") }, plan: sampleInvestorPlan };
const make = (w: RoleData, name: string, args: Record<string, unknown>) => prepare({ id: "1", name, args }, w, id);
const go = (w: RoleData, name: string, args: Record<string, unknown>) => { const ops = make(w, name, args); return { next: applyOps(w, ops), rows: rows(w, ops, true) }; };

describe("changes an AI prepares", () => {
  it("sets, raises and lowers a number, with finxan doing the maths", () => {
    const r = go(founder, "change_numbers", { cash: "500000", expenses: "-10%", revenue: "+2500" });
    expect(r.rows).toEqual([{ label: "Cash in the bank", before: "$300,000", after: "$500,000" }, { label: "Monthly expenses", before: "$45,000", after: "$40,500" }, { label: "Monthly revenue", before: "$20,000", after: "$22,500" }]);
    expect(r.next.data).toMatchObject({ cash: { amount: "500000", currency: "USD", source: "entered" } });
    expect(founder.data).toMatchObject({ cash: { amount: "300000" } });
  });
  it("adds, edits and removes entries in every workspace", () => {
    expect(go(founder, "change_list", { action: "add", list: "hires", name: "Designer", monthlyCost: "6000", startMonth: "3" })).toMatchObject({ rows: [{ label: "New hire: Designer", after: "monthly cost $6,000, start month 3, people 1" }], next: { data: { hires: [{}, {}, { id: "new", role: "Designer", count: 1, startMonth: 3, monthlyCost: { amount: "6000", currency: "USD" } }] } } });
    expect(go(owner, "change_list", { action: "edit", list: "receivables", number: "1", due: "2026-02-10" }).rows).toEqual([{ label: "Customer bill 1: Lotus Cafe, due", before: "1 Jan 2026", after: "10 Feb 2026" }]);
    expect((go(owner, "change_list", { action: "remove", list: "loans", number: "1" }).next.data as { loans: unknown[] }).loans).toEqual([]);
    expect(go(investor, "change_list", { action: "edit", list: "holdings", number: "1", valuation: "30000000", valuationDate: "2025-12-01" }).next.data).toMatchObject({ holdings: [{ valuation: { amount: "30000000", currency: "GBP" }, valuationDate: "2025-12-01" }, {}, {}, {}, {}] });
  });
  it("asks for missing details instead of guessing, and refuses bad values", () => {
    const bad: [RoleData, string, Record<string, unknown>, RegExp][] = [
      [founder, "change_list", { action: "add", list: "hires", name: "Designer" }, /Ask the user for: monthly cost, start month/],
      [investor, "change_list", { action: "add", list: "holdings", name: "Co", invested: "1000" }, /Don’t guess/],
      [investor, "change_list", { action: "edit", list: "holdings", number: "1", status: "realised" }, /Ask the user/],
      [founder, "change_list", { action: "remove", list: "holders", number: "1" }, /own company/], [founder, "change_list", { action: "remove", list: "hires", number: "9" }, /between 1 and 2/],
      [founder, "change_list", { action: "add", list: "loans" }, /list must be/], [founder, "change_numbers", { cash: "-5" }, /./], [founder, "change_numbers", { cash: "lots" }, /plain digits/], [founder, "change_numbers", { cash: "-200%" }, /below zero/],
      [founder, "change_numbers", { price: "5" }, /can’t be changed/], [founder, "change_plan", {}, /which setting/], [owner, "change_list", { action: "edit", list: "receivables", number: "1", due: "2026-02-31" }, /real date/],
    ];
    for (const [w, n, a, why] of bad) if (n === "change_numbers" && a.cash === "-5") expect(go(w, n, a).rows[0]!.after).toBe("$299,995"); else expect(() => make(w, n, a)).toThrow(why);
  });
  it("never shows the AI a name, and never gives edit tools to add-ons", () => {
    for (const w of [founder, owner, investor]) expect(JSON.stringify(details(w))).not.toMatch(/Lotus|Oven|Flour|engineer|Example|Angel/);
    expect(JSON.stringify(rows(founder, make(founder, "change_list", { action: "remove", list: "hires", number: "1" }), false))).not.toContain("engineer");
    for (const r of ["founder", "owner", "investor"] as const) expect(toolsFor(r).map((t) => t.name).join()).not.toMatch(/change|save/);
    expect(editTools(investor).map((t) => t.name)).toEqual(["change_plan", "change_list", "save_scenario"]);
  });
  it("returns a draft from a conversation, flags numbers nobody gave, and changes nothing", async () => {
    const before = JSON.stringify(founder), replies = [
      { content: null, tool_calls: [{ id: "a", function: { name: "change_list", arguments: JSON.stringify({ action: "add", list: "hires", name: "Designer", monthlyCost: "6000", startMonth: "2" }) } }, { id: "b", function: { name: "change_numbers", arguments: '{"cash":"777000"}' } }] },
      { content: "I’ve drafted a designer at $6,000 a month. Check it before you apply it." },
    ];
    const sent: any[] = [];
    const a = await ask(aiProvider("openai"), "m", async (_a, b) => { sent.push(structuredClone(b)); return { status: 200, body: { choices: [{ message: replies[sent.length - 1] }] } }; }, founder, "Add a designer at $6,000 a month from month two", [], [], undefined, id);
    expect(a.draft.map((o) => o.op)).toEqual(["add", "set"]);
    expect(a.unsure).toEqual(["777000"]);
    expect(a.unmatched).toEqual([]);
    expect(JSON.stringify(founder)).toBe(before);
    const back = JSON.parse(sent[1].messages.at(-2).content);
    expect(back.status).toMatch(/Nothing has changed/);
    expect(back.results_if_applied.map((r: { result: string }) => r.result)).toContain("Runway with plan");
  });
});

it("says any currency's name in the chosen language", () => {
  expect(speakable("You have €2.5M and £300.", "a")).toBe("You have 2.5 million euros and 300 British pounds.");
  expect([currencyWord("EUR", "f"), currencyWord("USD", "a"), currencyWord("INR", "h")]).toEqual([" euros", " dollars", " रुपये"]);
  expect(speakable("CHF\u00a05K", "a")).toBe("5 thousand Swiss francs");
  expect(speakable("A$20", "a")).toBe("20 Australian dollars");
});
