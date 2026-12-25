import { describe, expect, it } from "vitest";
import { sampleFounder, sampleFounderPlan, sampleHoldings, sampleInvestorPlan, sampleOwner, sampleOwnerPlan, type PaymentRecord } from "@finxan/engine";
import { AI_PROVIDERS, KnownNumbers, NEW_STATE, aiProvider, ask, buildQuestion, checkStripeKey, fromMinor, holdingsCsv, parseCsv, razorpayCsv, runTool, stripeProvider, HOLDINGS_TEMPLATE, type AITransport, type Reply, type RoleData, type StripeGet, type SyncState } from "../src";

const asOf = "2026-01-01";
const founder: RoleData = { role: "founder", currency: "INR", data: sampleFounder(asOf), plan: sampleFounderPlan };
const owner: RoleData = { role: "owner", currency: "INR", data: sampleOwner(asOf), plan: sampleOwnerPlan };
const investor: RoleData = { role: "investor", currency: "INR", data: { asOf, holdings: sampleHoldings(asOf) }, plan: sampleInvestorPlan };

describe("CSV", () => {
  it("handles quotes, commas, line breaks and a BOM", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\n')).toEqual([["a", "b"], ['x, "y"', "1\n2"]]);
  });
  const file = `id,amount,currency,status,fee,tax,created_at,amount_refunded,email,contact
pay_1,"1,500.00",INR,captured,35.40,5.40,31/01/2026 10:22:01,500,person@example.com,+910000000000
pay_2,99,INR,failed,,,2026-01-02,,,
pay_3,abc,INR,captured,,,2026-01-02,,,`;
  it("reads Razorpay payments and refunds, skips the rest with reasons, and keeps no personal data", () => {
    const r = razorpayCsv(file, "rupees");
    expect(r.rows).toEqual([
      { provider: "razorpay", id: "pay_1", kind: "payment", amount: "1500.00", fee: "35.40", currency: "INR", date: "2026-01-31" },
      { provider: "razorpay", id: "pay_1:refund", kind: "refund", amount: "500", fee: "0", currency: "INR", date: "2026-01-31" },
    ]);
    expect(r.skipped.map((s) => s.line)).toEqual([3, 4]);
    expect(JSON.stringify(r)).not.toMatch(/example\.com|\+91/);
    expect(razorpayCsv(file, "paise").rows[0]!.amount).toBe("15");
    expect(() => razorpayCsv("a,b\n1,2", "rupees")).toThrow(/columns/);
  });
  it("reads holdings and insists on a rate and date for other currencies", () => {
    let i = 0;
    const id = () => String(i++);
    expect(holdingsCsv(HOLDINGS_TEMPLATE, "INR", id).rows).toHaveLength(1);
    const usd = "company,invested,date,ownership_pct,valuation,valuation_date,currency,fx_rate,fx_date\nA,100,2024-01-01,1,20000,2025-01-01,USD,,\nB,100,2024-01-01,1,20000,2025-01-01,USD,85,2025-12-01\nC,100,2024-13-01,1,1,2025-01-01,,,";
    const r = holdingsCsv(usd, "INR", id);
    expect(r.rows.map((h) => h.company)).toEqual(["B"]);
    expect(r.rows[0]!.fx).toEqual({ from: "USD", to: "INR", rate: "85", date: "2025-12-01" });
    expect(r.skipped).toHaveLength(2);
  });
});

describe("Stripe", () => {
  const txn = (id: string, created: number, o = {}) => ({ id, type: "charge", amount: 10_000, fee: 320, currency: "inr", created, description: "Asha <asha@example.com>", ...o });
  const run = async (get: StripeGet, start: SyncState = NEW_STATE) => {
    const slept: number[] = [];
    const rows = new Map<string, PaymentRecord>();
    let state = start, error: Error | null = null;
    try {
      for await (const p of stripeProvider({ now: () => 1_770_000_000_000, sleep: async (ms) => void slept.push(ms) }).read(get, start)) {
        p.records.forEach((r) => rows.set(r.id, r));
        state = p.state;
      }
    } catch (e) { error = e as Error; }
    return { rows, state, error, slept };
  };
  const page = (data: unknown[], has_more = false): Reply => ({ status: 200, body: { data, has_more } });

  it("refuses secret keys and explains why", () => {
    expect(checkStripeKey("rk_live_abc123")).toBeNull();
    expect(checkStripeKey("sk_live_abc")).toMatch(/move money/);
    expect(checkStripeKey("pk_live_abc")).toMatch(/publishable/);
    expect(checkStripeKey("hello")).toMatch(/rk_live_/);
  });
  it("follows pages, sorts types and drops personal data", async () => {
    const calls: string[] = [];
    const r = await run(async (res, q) => {
      const after = q.find(([k]) => k === "starting_after")?.[1];
      calls.push(`${res}:${after ?? ""}`);
      if (res === "subscriptions") return page([{ id: "s1" }, { id: "s2" }]);
      return after ? page([txn("t3", 100, { type: "stripe_fee", amount: -50, fee: 0 }), txn("t4", 90, { type: "payout", amount: -5 })]) : page([txn("t1", 300), txn("t2", 200, { type: "refund", amount: -2500, fee: 0 })], true);
    });
    expect(calls).toEqual(["balance_transactions:", "balance_transactions:t2", "subscriptions:"]);
    expect([...r.rows.values()].map((x) => [x.id, x.kind, x.amount])).toEqual([["t1", "payment", "100"], ["t2", "refund", "25"], ["t3", "fee", "0.5"]]);
    expect(JSON.stringify([...r.rows.values()])).not.toContain("example.com");
    expect(r.state).toMatchObject({ newest: 300, resume: null, activeSubscriptions: 2 });
  });
  it("waits when rate limited, then carries on", async () => {
    let n = 0;
    const r = await run(async (res) => (res === "subscriptions" ? page([]) : n++ < 2 ? { status: 429, retryAfter: n === 1 ? 7 : null, body: null } : page([txn("t1", 1)])));
    expect(r.slept).toEqual([7000, 2000]);
    expect(r.rows.size).toBe(1);
  });
  it("resumes a sync that stopped half way, without gaps or duplicates", async () => {
    const all = Array.from({ length: 5 }, (_, i) => txn(`t${i}`, 500 - i));
    let broken = true;
    const get: StripeGet = async (res, q) => {
      if (res === "subscriptions") return page([]);
      const after = q.find(([k]) => k === "starting_after")?.[1];
      const from = after ? all.findIndex((t) => t.id === after) + 1 : 0;
      if (broken && from >= 4) return { status: 400, body: null };
      return page(all.slice(from, from + 2), from + 2 < all.length);
    };
    const a = await run(get);
    expect(a.error).not.toBeNull();
    expect(a.state.resume?.after).toBe("t3");
    expect(a.state.lastSync).toBeNull();
    broken = false;
    const b = await run(get, a.state);
    expect([...a.rows.keys(), ...b.rows.keys()]).toEqual(["t0", "t1", "t2", "t3", "t4"]);
    expect(b.state).toMatchObject({ newest: 500, resume: null });
  });
  it("explains missing permission, and works without subscriptions", async () => {
    expect((await run(async () => ({ status: 403, body: null }))).error!.message).toMatch(/balance transactions/);
    const r = await run(async (res) => (res === "subscriptions" ? { status: 403, body: null } : page([txn("t1", 1)])));
    expect(r.error).toBeNull();
    expect(r.state.activeSubscriptions).toBeNull();
  });
  it("respects currencies without two decimals", () => {
    expect([fromMinor(500, "JPY"), fromMinor(500, "INR"), fromMinor(500, "KWD")]).toEqual(["500", "5", "0.5"]);
  });
});

describe("number check", () => {
  const known = () => new KnownNumbers().add("6000000").add("40.526315789").add("12").add("2027-01-01").add("0.004");
  it.each([
    "Cash is ₹60 lakh, or 60,00,000.", "You keep 40.53%, about 41%.", "It lasts 12 months, to 1 January 2027.", "That is around January 2027.", "1. First point\n2. Second point", "₹0.6 cr", "₹0.60 crore in cash",
  ])("accepts %s", (t) => expect(known().unmatched(t)).toEqual([]));
  it.each([["You keep 45%.", "45"], ["It lasts 13 months.", "13"], ["Cash is ₹61 lakh.", "61 lakh"], ["By 2029.", "2029"], ["Nothing: 0", "0"], ["₹60 crore", "60 crore"]])("flags %s", (t, bad) => expect(known().unmatched(t)).toEqual([bad]));
});

describe("AI", () => {
  const openai = (message: object): Reply => ({ status: 200, body: { choices: [{ message }] } });
  it("runs tools locally, returns results, and flags an invented number", async () => {
    const sent: any[] = [];
    const call: AITransport = async (_a, body) => {
      sent.push(body);
      return sent.length === 1
        ? openai({ content: null, tool_calls: [{ id: "c1", function: { name: "what_if", arguments: '{"raise":"0","extraHires":"2","growthPct":"0"}' } }] })
        : openai({ content: "With 2 extra hires, today's 12 months gets shorter. You might also save ₹77 lakh." });
    };
    const a = await ask(aiProvider("openai"), "m", call, founder, "What if I hire 2 people?");
    expect(a.calculations.length).toBeGreaterThan(5);
    expect(a.unmatched).toEqual(["77 lakh"]);
    const result = sent[1].messages.at(-1);
    expect(result).toMatchObject({ role: "tool", tool_call_id: "c1" });
    expect(result.content).toContain("Runway with plan");
  });
  it("speaks Claude's format and returns its content unchanged", async () => {
    const sent: any[] = [];
    const first = [{ type: "thinking", thinking: "", signature: "s" }, { type: "tool_use", id: "t1", name: "loan", input: { amount: "1000000", ratePct: "10", months: "12" } }];
    const a = await ask(aiProvider("claude"), "m", async (_a, b) => { sent.push(b); return { status: 200, body: { content: sent.length === 1 ? first : [{ type: "text", text: "The EMI is ₹87,915.89 for 12 months." }] } }; }, founder, "Loan?");
    expect(a.unmatched).toEqual([]);
    expect(sent[1].messages[1]).toEqual({ role: "assistant", content: first });
    expect(sent[1].messages[2].content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
  });
  it("rejects unknown tools and bad arguments instead of guessing", () => {
    expect(() => runTool({ id: "1", name: "create_refund", args: {} }, founder)).toThrow();
    expect(() => runTool({ id: "1", name: "what_if", args: { raise: "2 crore" } }, founder)).toThrow(/digits/);
    expect(() => runTool({ id: "1", name: "what_if", args: { cash: "5" } }, founder)).toThrow();
  });
  it("never sends names of people, customers or companies", () => {
    const w = structuredClone(founder) as Extract<RoleData, { role: "founder" }>;
    w.data.holders[1]!.name = "Priya Secret";
    w.data.hires[0]!.role = "Secret role";
    expect(buildQuestion("q", w)).not.toMatch(/Secret/);
    expect(buildQuestion("q", owner)).not.toMatch(/Lotus|Wedding|Flour|Fridge|Oven/);
    expect(buildQuestion("q", investor)).not.toMatch(/Example/);
  });
  it("turns service errors into plain advice", async () => {
    await expect(ask(aiProvider("gemini"), "m", async () => ({ status: 401, body: {} }), investor, "q")).rejects.toThrow(/key/);
  });
  it("has all six providers", () => expect(AI_PROVIDERS).toHaveLength(6));
});
