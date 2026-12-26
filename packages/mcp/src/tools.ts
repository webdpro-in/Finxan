import { ROLE_WORD, compare, decideTools, keyResults, reachTarget, runTool, short, toolsFor, type RoleData, type Shared, type ToolSpec } from "@finxan/connect";
import { cashResult, isCurrency, type Calc } from "@finxan/engine";

const num = (description: string) => ({ type: "string", pattern: "^-?[0-9]+(\\.[0-9]+)?$", description: `${description}. Plain digits, no commas or units` });
const currency = { type: "string", pattern: "^[A-Z]{3}$", description: "Currency of the amounts, as a three-letter code such as USD, EUR or INR" };
const RULES = "Report finxan's numbers exactly. Never calculate, estimate or invent one. If the user asks which option to pick, use finxan's comparison with their goal, then say which fits best, why, what they give up and the main risk. Never tell anyone to buy, sell or hold an investment.";

const spec = (role: RoleData["role"], name: string): ToolSpec => toolsFor(role).find((t) => t.name === name)!;
const withCurrency = (t: ToolSpec): ToolSpec => { const s = t.schema as { properties: object; required: string[] }; return { ...t, description: `${t.description} ${RULES}`, schema: { ...s, properties: { currency, ...s.properties }, required: ["currency", ...s.required] } }; };

const ROLES = ["founder", "owner", "investor"] as const;
const settings = (role: RoleData["role"]) => (spec(role, "what_if").schema as { properties: Record<string, object> }).properties;
const PLAN = "Recalculates the results of the workspace open in finxan with some settings changed. Settings you leave out keep the user's plan. Nothing in finxan changes.";

/** Every tool reads or calculates. None can change data, move money or reach the internet.
    The list is always the same, because AI apps keep it after the person opens another workspace. */
export function tools(): ToolSpec[] {
  return [
    { name: "my_numbers", description: `The user's current results from the finxan app, with names removed. Call this first when they ask about their own business or investments. ${RULES}`, schema: { type: "object", properties: {}, additionalProperties: false } },
    { name: "what_if", description: `${PLAN} Allowed settings depend on the open workspace. ${ROLES.map((r) => `${ROLE_WORD[r]}: ${Object.keys(settings(r)).join(", ")}`).join(". ")}. my_numbers says which role is open. ${RULES}`, schema: { type: "object", properties: Object.assign({}, ...ROLES.map(settings)), additionalProperties: false } },
    ...ROLES.map((r) => ({ name: `${r}_what_if`, description: `${PLAN} Only for a ${ROLE_WORD[r]} workspace. ${RULES}`, schema: spec(r, "what_if").schema })),
    ...(["founder", "owner"] as const).map((r) => { const t = decideTools({ role: r })[0]!; return { ...t, name: `${r}_compare_options`, description: `${t.description.replace(" from the facts", "").replace("the one in the facts", "the user's saved goal")} Only for a ${ROLE_WORD[r]} workspace. Ask for their goal first if they haven't said it. ${RULES}` }; }),
    { ...decideTools({ role: "investor" })[0]!, name: "investor_needed_exit", description: `${decideTools({ role: "investor" })[0]!.description} Only for an investor workspace. ${RULES}` },
    { name: "runway", description: `How long cash lasts with steady revenue and expenses. ${RULES}`, schema: { type: "object", properties: { currency, cash: num("Cash in the bank"), revenue: num("Monthly revenue"), expenses: num("Monthly expenses") }, required: ["currency", "cash", "revenue", "expenses"], additionalProperties: false } },
    withCurrency(spec("founder", "loan")), withCurrency(spec("owner", "break_even")), withCurrency(spec("founder", "returns")),
  ];
}

const show = (list: Calc[]) => list.map((c) => ({ ...short(c), working: c.working, assumes: c.assumptions }));
const HELP = "finxan isn't sharing any numbers yet. In the finxan app, open Connections, choose Claude and select Allow. You can still use the other finxan tools with numbers from this chat.";

export function call(name: string, args: Record<string, unknown>, shared: Shared | null, today: string): unknown {
  const only = ROLES.find((r) => name === `${r}_what_if`);
  if (name === "my_numbers" || name === "what_if" || only) {
    if (!shared) return { message: HELP };
    const w = shared.workspace;
    if (only && only !== w.role) throw new Error(`A ${ROLE_WORD[w.role]} workspace is open in finxan, so ${name} can’t be used. Use ${w.role}_what_if with: ${Object.keys(settings(w.role)).join(", ")}`);
    const about = { role: w.role, currency: w.currency, savedAt: shared.savedAt, ...(shared.sample ? { warning: "This is invented sample data, not the user's real numbers." } : {}) };
    return name === "my_numbers" ? { ...about, results: show(keyResults(w)), plan: w.plan } : { ...about, changed: args, results: show(runTool({ id: "1", name: "what_if", args }, w)) };
  }
  const decide = ROLES.find((r) => name === (r === "investor" ? "investor_needed_exit" : `${r}_compare_options`));
  if (decide) {
    if (!shared) return { message: HELP };
    const w = shared.workspace;
    if (decide !== w.role) throw new Error(`A ${ROLE_WORD[w.role]} workspace is open in finxan, so ${name} can’t be used.`);
    const about = { role: w.role, currency: w.currency, ...(shared.sample ? { warning: "This is invented sample data, not the user's real numbers." } : {}) };
    if (decide === "investor") return { ...about, results: show([reachTarget(args, w)]) };
    const c = compare(args, w);
    return { ...about, ...c.reply, results: show(c.results) };
  }
  const { currency: c, ...rest } = args;
  if (!isCurrency(c)) throw new Error("currency must be a three-letter code such as USD, EUR or INR");
  if (name === "runway") {
    const m = (k: string) => { const v = String(rest[k] ?? ""); if (!/^-?\d+(\.\d+)?$/.test(v)) throw new Error(`${k} must be plain digits`); return { amount: v, currency: c, source: "entered" as const }; };
    const r = cashResult({ currency: c, asOf: today, cash: m("cash"), revenue: m("revenue"), expenses: m("expenses"), growthPct: { value: "0", source: "assumed" }, events: [] });
    return { results: show([r.netBurn, r.runway, r.cashOut]) };
  }
  const role = name === "break_even" ? "owner" : "founder";
  return { results: show(runTool({ id: "1", name, args: rest }, { role, currency: c, data: {}, plan: {} } as unknown as RoleData)) };
}
