import { sampleFounder, sampleFounderPlan, sampleHoldings, sampleInvestorPlan, sampleOwner, sampleOwnerPlan, formatValue } from "@finxan/engine";
import { describe, expect, it } from "vitest";
import { LANGUAGES, TOPICS, instant, keyResults, language, question, speakable, systemPrompt, tell, topicOf, voiceName, type Lang, type RoleData } from "../src";

const AS_OF = "2026-01-01";
const founder: RoleData = { role: "founder", currency: "INR", data: sampleFounder(AS_OF), plan: sampleFounderPlan };
const owner: RoleData = { role: "owner", currency: "INR", data: sampleOwner(AS_OF), plan: sampleOwnerPlan };
const investor: RoleData = { role: "investor", currency: "INR", data: { asOf: AS_OF, holdings: sampleHoldings(AS_OF) }, plan: sampleInvestorPlan };
const all = [founder, owner, investor];

describe("languages and voices", () => {
  it("has 54 different voices, split the way the model lists them", () => {
    expect(Object.fromEntries(LANGUAGES.map((l) => [l.code, l.voices.length]))).toEqual({ a: 20, b: 8, h: 4, e: 3, f: 1, i: 2, p: 3, j: 5, z: 8 });
    expect(new Set(LANGUAGES.flatMap((l) => l.voices)).size).toBe(54);
    expect(LANGUAGES.every((l) => l.voices.every((v) => v.startsWith(l.code)))).toBe(true);
    expect([voiceName("hf_alpha"), voiceName("am_adam")]).toEqual(["Alpha, woman", "Adam, man"]);
  });
  it("asks an AI for the chosen language only when there is one", () => {
    expect(systemPrompt("founder", "Hindi")).toContain("Write the whole answer in Hindi");
    expect(systemPrompt("founder")).not.toContain("whole answer in");
  });
});

describe("saying amounts aloud", () => {
  it.each<[string, Lang, string]>([
    ["You keep ₹5 lakh and 40.53%.", "a", "You keep 5 lakh rupees and 40.53 percent."],
    ["₹1.55 cr is 1.98x", "b", "1.55 crore rupees is 1.98 times"],
    ["$1.2M", "a", "1.2 million dollars"],
    ["−₹12,34,567", "a", "minus 1234567 rupees"],
    ["₹5 लाख", "h", "5 लाख रुपये"],
    ["₹500.000", "e", "500000 rupias"],
    ["₹5 lakh", "f", "500000 roupies"],
    ["40,53%", "i", "40,53 per cento"],
    ["₹2,00,00,000", "j", "20000000ルピー"],
    ["₹20,000,000 和 40.53%", "z", "20000000卢比 和 40.53%"],
    ["**Cash** lasts 12 months", "a", "Cash lasts 12 months"],
  ])("%s in %s", (from, lang, to) => expect(speakable(from, lang)).toBe(to));
  it("writes money for each language without changing it", () => {
    const m = { kind: "money", amount: "15500000", currency: "INR" } as const;
    expect((["a", "h", "e", "z"] as Lang[]).map((l) => tell(m, l))).toEqual(["₹1.55 cr", "₹1.55 करोड़", "₹15.500.000", "₹15,500,000"]);
    expect(tell({ kind: "status", code: "missing", text: "Add cash" }, "a")).toBeNull();
  });
});

describe("answers without an AI", () => {
  const cases = all.flatMap((w) => LANGUAGES.flatMap((l) => TOPICS[w.role].map((t) => [w.role, l.code, t, w] as const)));
  it.each(cases)("%s in %s: %s", (_role, lang, topic, w) => {
    const a = instant(w, topic, lang);
    expect(a.text).not.toMatch(/\{\d\}|undefined|null/);
    expect(a.calculations.length).toBeGreaterThan(0);
    // Every number in the words is an engine value, or one of the fixed what-if percentages.
    let rest = a.text;
    for (const c of a.calculations) rest = rest.split(tell(c.value, lang)!).join("");
    expect(rest.replace(/\b(10|5|40)\s?%/g, "")).not.toMatch(/\d/);
    // And the button's own question leads back to the same answer.
    expect(topicOf(question(topic, lang), w.role)).toBe(topic);
  });
  it("matches what the dashboard shows", () => {
    const shown = keyResults(founder).map((c) => formatValue(c.value));
    for (const t of ["runway", "share", "burn"] as const) instant(founder, t, "a").calculations.forEach((c) => expect(shown).toContain(formatValue(c.value)));
  });
  it("understands a Hindi question with small spelling slips from listening", () => expect(topicOf("मेरा पेसा कितने महिने चिलेगा", "founder")).toBe("runway"));
  it("leaves questions it can't answer to an AI", () => {
    expect(topicOf("What if I raise 3 crore?", "founder")).toBeNull();
    expect(topicOf("Tell me a joke", "founder")).toBeNull();
    expect(instant(founder, null, "e").calculations).toEqual([]);
  });
  it("says so when numbers are missing", () => {
    const blank = { ...founder, data: { ...founder.data, cash: { ...founder.data.cash, amount: "" } } } as RoleData;
    expect(instant(blank, "runway", "a").text).toBe("I need a few more of your numbers before I can answer that.");
  });
  it("has a language for every code", () => expect(language("z").own).toBe("中文"));
});
