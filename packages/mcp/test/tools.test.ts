import { sampleFounder, sampleFounderPlan, sampleHoldings, sampleInvestorPlan, sampleOwner, sampleOwnerPlan } from "@finxan/engine";
import { chatSummary, toShared, type RoleData, type Shared } from "@finxan/connect";
import { describe, expect, test } from "vitest";
import { call, tools } from "../src/tools";

const D = "2026-01-01";
const all: RoleData[] = [
  { role: "founder", currency: "INR", data: { ...sampleFounder(D), hires: [{ ...sampleFounder(D).hires[0]!, role: "SECRET hire" }], holders: sampleFounder(D).holders.map((h) => ({ ...h, name: "SECRET holder" })) }, plan: sampleFounderPlan },
  { role: "owner", currency: "INR", data: { ...sampleOwner(D), loans: sampleOwner(D).loans.map((l) => ({ ...l, name: "SECRET" })), receivables: sampleOwner(D).receivables.map((b) => ({ ...b, party: "SECRET" })), payables: sampleOwner(D).payables.map((b) => ({ ...b, party: "SECRET" })) }, plan: sampleOwnerPlan },
  { role: "investor", currency: "INR", data: { asOf: D, holdings: sampleHoldings(D).map((h) => ({ ...h, company: "SECRET" })) }, plan: sampleInvestorPlan },
];
const share = (w: RoleData) => JSON.parse(toShared(w, false, "2026-01-01T00:00:00Z")) as Shared;

describe("Claude add-on", () => {
  test.each(all)("shares no names for $role, and gives the same results as the app", (w) => {
    expect(JSON.stringify(share(w))).not.toContain("SECRET");
    expect(chatSummary(w, "")).not.toContain("SECRET");
    const own = { ...share(w), workspace: w };
    const strip = (x: unknown) => (x as { results: { result: string; value: string }[] }).results.map((r) => [r.result, r.value]);
    expect(strip(call("my_numbers", {}, share(w), D))).toEqual(strip(call("my_numbers", {}, own, D)));
    expect(JSON.stringify(call("my_numbers", {}, share(w), D))).not.toContain("SECRET");
  });
  test("ranks options against a goal without sharing their names, and never for the wrong role", () => {
    const f = all[0]! as Extract<RoleData, { role: "founder" }>, w: RoleData = { ...f, goal: { months: "18", share: "0", first: "share" }, options: [{ id: "SECRET", name: "SECRET Capital", plan: { ...f.plan, raise: "0", poolPct: "0" } }, { id: "SECRET2", name: "SECRET Fund", plan: f.plan }] };
    expect(JSON.stringify(share(w))).not.toContain("SECRET");
    const r = call("founder_compare_options", {}, share(w), D) as { fits_best: string; ranked: { option: string; misses: string[] }[] };
    expect(r.ranked.map((x) => x.option)).toContain("Option 2");
    expect(r.ranked.find((x) => x.option === "Option 1")!.misses).toEqual(["cash"]);
    expect(JSON.stringify(call("investor_needed_exit", { target: "3" }, share(all[2]!), D))).toContain("Exit value you’d need");
    expect(() => call("owner_compare_options", {}, share(w), D)).toThrow("A founder workspace is open");
    expect(JSON.stringify(call("founder_compare_options", {}, null, D))).toContain("Connections");
  });
  test("runway, loan, break-even and returns come from the engine", () => {
    expect(JSON.stringify(call("runway", { currency: "INR", cash: "6000000", revenue: "0", expenses: "500000" }, null, D))).toContain("12 months");
    expect(JSON.stringify(call("loan", { currency: "INR", amount: "1000000", ratePct: "10", months: "12" }, null, D))).toContain("87915.89");
  });
  test("a what-if changes the answer but not the shared copy", () => {
    const s = share(all[0]!), before = JSON.stringify(s), r = call("what_if", { extraHires: "2" }, s, D);
    expect(JSON.stringify(r)).toContain("Runway");
    expect(JSON.stringify(s)).toBe(before);
  });
  // Reported bug: the list was built from the role open when Claude started, then used after another workspace was opened.
  test("the tool list survives switching workspaces, and every role's settings work", () => {
    const listed = JSON.stringify(tools()), SET = { founder: { growthPct: "5" }, owner: { pricePct: "5" }, investor: { dilutionPct: "10" } };
    for (const w of [all[2]!, all[0]!, all[1]!, all[2]!]) {
      const s = share(w);
      for (const name of ["what_if", `${w.role}_what_if`]) {
        const t = tools().find((x) => x.name === name)!, allowed = Object.keys((t.schema as { properties: object }).properties);
        expect(allowed).toEqual(expect.arrayContaining(Object.keys(SET[w.role])));
        expect(JSON.stringify(call(name, SET[w.role], s, D))).toContain(`"role":"${w.role}"`);
      }
      expect(JSON.stringify(tools())).toBe(listed);
    }
    expect(Object.keys((tools().find((t) => t.name === "founder_what_if")!.schema as { properties: object }).properties)).toEqual(["growthPct", "extraHires", "hireCost", "raise", "preMoney", "closeMonth", "poolPct", "poolMode", "exitValue"]);
  });
  test("a setting from another role names the open role and the allowed settings", () => {
    expect(() => call("what_if", { dilutionPct: "10" }, share(all[0]!), D)).toThrow(/dilutionPct isn’t a setting in this founder workspace.*growthPct.*exitValue/);
    expect(() => call("investor_what_if", { dilutionPct: "10" }, share(all[0]!), D)).toThrow(/A founder workspace is open.*founder_what_if.*growthPct/);
  });
  test("without sharing it explains how to turn it on, and bad input is refused", () => {
    expect(JSON.stringify(call("my_numbers", {}, null, D))).toContain("Connections");
    expect(JSON.stringify(call("what_if", {}, null, D))).toContain("Connections");
    expect(() => call("runway", { currency: "XXX" }, null, D)).toThrow("three-letter code");
    expect(() => call("runway", { currency: "INR", cash: "lots", revenue: "0", expenses: "1" }, null, D)).toThrow("plain digits");
  });
});
