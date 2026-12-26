import { D, formatDate, formatMoney, parseDate, trim, type Currency, type MoneyInput, type NumInput } from "@finxan/engine";
import type { RoleData, ToolCall, ToolSpec } from "./ai";

/**
 * Changes an AI may prepare. It can only write a draft: nothing here saves anything.
 * The app shows the draft with old and new values, and applies it when the person approves.
 */
export type ListId = "hires" | "holders" | "receivables" | "payables" | "loans" | "holdings";
type Text = Record<string, string>;
export type Op =
  | { op: "set"; key: string; value: string }
  | { op: "plan"; plan: Text }
  | { op: "add"; list: ListId; id: string; item: Text }
  | { op: "edit"; list: ListId; id: string; item: Text }
  | { op: "remove"; list: ListId; id: string }
  | { op: "scenario"; id: string; name: string; plan: Text };
export interface DraftRow { label: string; before: string; after: string }

type Kind = "money" | "count" | "percent" | "number" | "date" | "text" | readonly string[];
interface Def { label: string; kind: Kind; need?: boolean; or?: string; plain?: boolean; most?: number }
type Defs = Record<string, Def>;
type Role = RoleData["role"];

const money = (label: string, need = false): Def => ({ label, kind: "money", need });
const NUMBERS: Record<Role, Defs> = {
  founder: { cash: money("Cash in the bank"), revenue: money("Monthly revenue"), expenses: money("Monthly expenses") },
  owner: { cash: money("Cash today"), price: money("Price per sale"), units: { label: "Sales a month", kind: "number" }, unitCost: money("Cost per sale"), fixedCosts: money("Fixed costs a month"), safety: money("Safety level") },
  investor: {},
};
/** An owner who gave only monthly totals has two amounts instead of prices and units. */
const SIMPLE: Defs = { cash: money("Cash today"), price: money("Sales a month"), fixedCosts: money("Costs a month"), safety: money("Safety level") };
export const PLAN_DEFS: Record<Role, Defs> = {
  founder: {
    growthPct: { label: "Revenue growth a month", kind: "percent" }, extraHires: { label: "Extra hires", kind: "count" }, hireCost: money("Monthly cost per extra hire"), raise: money("Raise amount"), preMoney: money("Pre-money valuation"),
    closeMonth: { label: "Round closes in month", kind: "count" }, poolPct: { label: "ESOP pool", kind: "percent" }, poolMode: { label: "Pool is set", kind: ["post", "pre"] }, exitValue: money("Exit value"),
  },
  owner: {
    pricePct: { label: "Price change", kind: "percent" }, volumePct: { label: "Sales change", kind: "percent" }, costPct: { label: "Cost change", kind: "percent" }, purchase: money("One-time purchase"), newLoan: money("New loan"),
    loanRatePct: { label: "Loan interest a year", kind: "percent" }, loanMonths: { label: "Loan length in months", kind: "count" }, hireCost: money("Monthly cost of a new hire"),
  },
  investor: { exitMultiple: { label: "Exit value, times today’s", kind: "number" }, exitYears: { label: "Years until exit", kind: "number" }, dilutionPct: { label: "Future dilution", kind: "percent" }, lossPct: { label: "Value lost", kind: "percent" } },
};
interface ListDef { noun: string; /** Where the name is kept. */ name: string; fields: Defs }
export const LISTS: Record<ListId, ListDef> = {
  hires: { noun: "Hire", name: "role", fields: { monthlyCost: money("monthly cost", true), count: { label: "people", kind: "count", or: "1", plain: true, most: 10_000 }, startMonth: { label: "start month", kind: "count", need: true, plain: true, most: 120 } } },
  holders: { noun: "Owner", name: "name", fields: { kind: { label: "type", kind: ["founder", "investor", "pool", "other"], or: "other" }, pct: { label: "ownership", kind: "percent", need: true, most: 100 } } },
  receivables: { noun: "Customer bill", name: "party", fields: { amount: money("amount", true), due: { label: "due", kind: "date", need: true } } },
  payables: { noun: "Supplier bill", name: "party", fields: { amount: money("amount", true), due: { label: "due", kind: "date", need: true } } },
  loans: { noun: "Loan", name: "name", fields: { balance: money("balance", true), ratePct: { label: "interest a year", kind: "percent", need: true }, emi: money("monthly payment", true), monthsLeft: { label: "months left", kind: "count", need: true }, nextDue: { label: "next payment", kind: "date", need: true } } },
  holdings: {
    noun: "Company", name: "company",
    fields: { invested: money("invested", true), date: { label: "invested on", kind: "date", need: true }, ownershipPct: { label: "ownership", kind: "percent", need: true, most: 100 }, valuation: money("company valuation", true), valuationDate: { label: "valued on", kind: "date", need: true }, status: { label: "status", kind: ["estimated", "realised"], or: "estimated" }, proceeds: money("money received"), proceedsDate: { label: "received on", kind: "date" } },
  },
};
const OF: Record<Role, ListId[]> = { founder: ["hires", "holders"], owner: ["receivables", "payables", "loans"], investor: ["holdings"] };
const numbersFor = (w: RoleData): Defs => (w.role === "owner" && w.simple ? SIMPLE : NUMBERS[w.role]);

type Row = Record<string, unknown> & { id: string; me?: boolean };
const rows = (w: RoleData, list: ListId): Row[] => ((w.data as unknown as Record<string, Row[]>)[list] ?? []);
/** The bare value of a field, however it is stored. */
const bare = (v: unknown): string => (v && typeof v === "object" ? ((v as MoneyInput).amount ?? (v as NumInput).value ?? "") : v === undefined || v === null ? "" : String(v));

/** The person's own entries, with every name left out. */
export function details(w: RoleData): object {
  const out: Record<string, unknown> = { asOf: w.data.asOf };
  for (const k of Object.keys(numbersFor(w))) out[k] = bare((w.data as unknown as Row)[k]);
  for (const list of OF[w.role]) out[list] = rows(w, list).map((r, i) => ({ number: i + 1, ...(r.me ? { me: true } : {}), ...Object.fromEntries(Object.keys(LISTS[list].fields).filter((k) => bare(r[k]) !== "").map((k) => [k, bare(r[k])])), ...(r.fx || (r.invested as MoneyInput | undefined)?.currency !== undefined ? { currency: (r.invested as MoneyInput).currency } : {}) }));
  return out;
}

const VALUE = "^[+-]?[0-9]+(\\.[0-9]+)?%?$";
const HOW = "Plain digits set the value. To change it by an amount or a percentage, write +5000, -5000, +10% or -10%, and finxan works out the result";
const schemaOf = (d: Def, relative = false): object => {
  if (typeof d.kind === "object") return { type: "string", enum: d.kind, description: d.label };
  if (d.kind === "text") return { type: "string", description: d.label };
  if (d.kind === "date") return { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: `${d.label}, YYYY-MM-DD` };
  return { type: "string", pattern: relative ? VALUE : "^-?[0-9]+(\\.[0-9]+)?$", description: `${d.label}. ${relative ? HOW : "Plain digits, no commas or units"}` };
};
const object = (properties: object, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const DRAFT = "This prepares a draft. The user sees the old and new values and decides whether to apply it.";

/** Offered only inside finxan. Add-ons for other apps never get these. */
export function editTools(w: RoleData): ToolSpec[] {
  const plan = Object.fromEntries(Object.entries(PLAN_DEFS[w.role]).map(([k, d]) => [k, schemaOf(d)])), nums = numbersFor(w), lists = OF[w.role];
  const fields: Record<string, object> = {};
  for (const l of lists) for (const [k, d] of Object.entries(LISTS[l].fields)) fields[k] ??= { ...schemaOf(d), description: `${lists.filter((x) => k in LISTS[x].fields).join(", ")}: ${(schemaOf(d) as { description: string }).description}` };
  return [
    ...(Object.keys(nums).length ? [{ name: "change_numbers", description: `Changes the user's real numbers. Include only what changes. ${DRAFT}`, schema: object(Object.fromEntries(Object.entries(nums).map(([k, d]) => [k, schemaOf(d, true)]))) }] : []),
    { name: "change_plan", description: `Changes the user's current plan settings. Include only what changes. ${DRAFT}`, schema: object(plan) },
    { name: "change_list", description: `Adds, edits or removes one entry in ${lists.join(", ")}. Entries are numbered in the facts. ${lists.includes("hires") ? "Start month 1 is the month that begins on asOf. " : ""}${DRAFT}`, schema: object({ action: { type: "string", enum: ["add", "edit", "remove"] }, list: { type: "string", enum: lists }, number: { type: "string", pattern: "^[0-9]+$", description: "Which entry to edit or remove" }, name: { type: "string", description: "Name of the person, role, company or bill, as the user wrote it" }, ...fields }, ["action", "list"]) },
    { name: "save_scenario", description: `Saves a named scenario to compare later, without changing the current plan. Settings you leave out keep the user's plan. ${DRAFT}`, schema: object({ name: { type: "string", description: "Short name" }, ...plan }, ["name"]) },
  ];
}
export const isEdit = (name: string) => ["change_numbers", "change_plan", "change_list", "save_scenario"].includes(name);

const NUM = /^-?\d+(\.\d+)?$/;
/** Checks one value the AI wrote and returns it as plain text, or says exactly what is wrong. */
function check(key: string, d: Def, raw: unknown): string {
  const v = String(raw ?? "").trim();
  if (typeof d.kind === "object") { if (!d.kind.includes(v)) throw new Error(`${key} must be one of ${d.kind.join(", ")}`); return v; }
  if (d.kind === "date") { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${key} must be a real date written YYYY-MM-DD`); try { parseDate(v); } catch { throw new Error(`${key} must be a real date written YYYY-MM-DD`); } return v; }
  if (!NUM.test(v)) throw new Error(`${key} must be plain digits`);
  const n = new D(v);
  if ((d.kind === "money" || d.kind === "count") && n.isNegative() && !n.isZero()) throw new Error(`${key} cannot be below zero`);
  if (d.kind === "count" && !n.isInteger()) throw new Error(`${key} must be a whole number`);
  if (d.most !== undefined && (n.gt(d.most) || n.isNegative() || (d.kind === "count" && n.lt(1)))) throw new Error(`${key} must be between ${d.kind === "count" ? 1 : 0} and ${d.most}`);
  return n.toFixed();
}
const known = (defs: Defs, args: Record<string, unknown>, skip: string[] = []): [string, Def, unknown][] => Object.entries(args).filter(([k, v]) => !skip.includes(k) && v !== undefined && v !== null && v !== "").map(([k, v]) => {
  const d = defs[k];
  if (!d) throw new Error(`${k} can’t be changed here. You can use: ${Object.keys(defs).join(", ")}`);
  return [k, d, v];
});
const named = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

/** Turns one request from the AI into draft steps. `w` already includes earlier steps of the same draft. */
export function prepare(call: ToolCall, w: RoleData, newId: () => string): Op[] {
  const args = call.args;
  if (call.name === "change_numbers") {
    const list = known(numbersFor(w), args);
    if (!list.length) throw new Error("Say which number to change");
    return list.map(([k, d, raw]) => {
      const v = String(raw).trim(), now = bare((w.data as unknown as Row)[k]);
      if (!/^[+-]|%$/.test(v)) return { op: "set", key: k, value: check(k, d, v) };
      const m = /^([+-])(\d+(?:\.\d+)?)(%?)$/.exec(v);
      if (!m) throw new Error(`${k} must be plain digits, or a change such as +5000 or -10%`);
      if (!NUM.test(now)) throw new Error(`${k} has no value yet, so it can’t be raised or lowered. Ask the user for it`);
      const by = m[3] ? new D(now).times(m[2]!).div(100) : new D(m[2]!), next = m[1] === "+" ? new D(now).plus(by) : new D(now).minus(by);
      return { op: "set", key: k, value: check(k, d, next.toFixed()) };
    });
  }
  const plan = (skip: string[] = []) => Object.fromEntries(known(PLAN_DEFS[w.role], args, skip).map(([k, d, v]) => [k, check(k, d, v)]));
  if (call.name === "change_plan") { const p = plan(); if (!Object.keys(p).length) throw new Error("Say which setting to change"); return [{ op: "plan", plan: p }]; }
  if (call.name === "save_scenario") { const name = named(args.name); if (!name) throw new Error("A scenario needs a name"); return [{ op: "scenario", id: newId(), name, plan: { ...(w.plan as unknown as Text), ...plan(["name"]) } }]; }
  const list = args.list as ListId;
  if (!OF[w.role].includes(list)) throw new Error(`list must be one of ${OF[w.role].join(", ")}`);
  const def = LISTS[list], all = rows(w, list), item = Object.fromEntries(known(def.fields, args, ["action", "list", "number", "name"]).map(([k, d, v]) => [k, check(k, d, v)])), name = named(args.name);
  if (name) item[def.name] = name;
  if (args.action === "add") {
    const sold = item.status === "realised", need = Object.entries(def.fields).filter(([k, d]) => (sold ? ["invested", "date", "proceeds", "proceedsDate"].includes(k) : d.need) && !item[k]).map(([, d]) => d.label);
    if (need.length) throw new Error(`Ask the user for: ${need.join(", ")}. Don’t guess`);
    for (const [k, d] of Object.entries(def.fields)) if (d.or && !item[k]) item[k] = d.or;
    if (sold) { item.ownershipPct ??= "0"; item.valuation ??= "0"; item.valuationDate ??= item.proceedsDate!; }
    item[def.name] ??= def.noun;
    return [{ op: "add", list, id: newId(), item }];
  }
  const row = all[Number(args.number) - 1];
  if (!row) throw new Error(all.length ? `number must be between 1 and ${all.length}` : `There is nothing in ${list} yet`);
  if (args.action === "remove") { if (row.me) throw new Error("The user can’t be removed from their own company"); return [{ op: "remove", list, id: row.id }]; }
  if (args.action !== "edit") throw new Error("action must be add, edit or remove");
  if (!Object.keys(item).length) throw new Error("Say what to change on that entry");
  if (item.status === "realised" && !(item.proceeds ?? bare(row.proceeds))) throw new Error("Ask the user how much they received, and when. Don’t guess");
  return [{ op: "edit", list, id: row.id, item }];
}

/** The workspace as it would be with the draft applied. The workspace passed in is not changed. */
export function applyOps<W extends RoleData>(w: W, ops: Op[]): W {
  let out: RoleData = w;
  const put = (d: Def | undefined, v: string, currency: Currency): unknown => (d?.kind === "money" ? { amount: v, currency, source: "entered" } : !d || d.plain || d.kind === "date" || typeof d.kind === "object" ? (d?.plain ? Number(v) : v) : { value: v, source: "entered" });
  for (const o of ops) {
    if (o.op === "plan") out = { ...out, plan: { ...out.plan, ...o.plan } } as RoleData;
    else if (o.op === "set") out = { ...out, data: { ...out.data, [o.key]: put(numbersFor(out)[o.key], o.value, out.currency) } } as RoleData;
    else if (o.op !== "scenario") {
      const def = LISTS[o.list], old = rows(out, o.list), fill = (item: Text, currency: Currency) => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, put(def.fields[k], v, currency)]));
      const next = o.op === "remove" ? old.filter((r) => r.id !== o.id) : o.op === "add" ? [...old, { id: o.id, ...fill(o.item, out.currency) }] : old.map((r) => (r.id === o.id ? { ...r, ...fill(o.item, (r.invested as MoneyInput | undefined)?.currency ?? out.currency) } : r));
      out = { ...out, data: { ...out.data, [o.list]: next } } as RoleData;
    }
  }
  return out as W;
}

const show = (d: Def, v: string, currency: Currency): string => {
  if (v === "") return "Not set";
  if (d.kind === "date") return formatDate(v);
  if (typeof d.kind === "object" || d.kind === "text") return ({ post: "after the round", pre: "before the round", estimated: "still held", realised: "sold" } as Text)[v] ?? v;
  return d.kind === "money" ? formatMoney(new D(v), currency, "full") : `${trim(new D(v)).replace("-", "−")}${d.kind === "percent" ? "%" : ""}`;
};
/** Old and new values for every change. Without `names`, entries are numbered, which is what the AI sees. */
export function describe(w: RoleData, ops: Op[], names: boolean): DraftRow[] {
  const out: DraftRow[] = [];
  let now = w;
  for (const o of ops) {
    if (o.op === "set") { const d = numbersFor(now)[o.key]!; out.push({ label: d.label, before: show(d, bare((now.data as unknown as Row)[o.key]), w.currency), after: show(d, o.value, w.currency) }); }
    else if (o.op === "plan") for (const [k, v] of Object.entries(o.plan)) { const d = PLAN_DEFS[w.role][k]!; out.push({ label: `Plan: ${d.label.toLowerCase()}`, before: show(d, (now.plan as unknown as Text)[k] ?? "", w.currency), after: show(d, v, w.currency) }); }
    else if (o.op === "scenario") { const changed = Object.entries(o.plan).filter(([k, v]) => (now.plan as unknown as Text)[k] !== v).map(([k, v]) => { const d = PLAN_DEFS[w.role][k]!; return `${d.label.toLowerCase()} ${show(d, v, w.currency)}`; }); out.push({ label: `New scenario: ${o.name}`, before: "", after: changed.join(", ") || "Same as your plan" }); }
    else {
      const def = LISTS[o.list], all = rows(now, o.list), at = all.findIndex((r) => r.id === o.id), row = all[at], money = (row?.invested as MoneyInput | undefined)?.currency ?? w.currency;
      const title = o.op === "add" ? `New ${def.noun.toLowerCase()}${names ? `: ${o.item[def.name]}` : ""}` : `${def.noun} ${at + 1}${names && row ? `: ${bare(row[def.name])}` : ""}`;
      const list = (item: Text) => Object.entries(item).filter(([k]) => def.fields[k]).map(([k, v]) => `${def.fields[k]!.label} ${show(def.fields[k]!, v, money)}`).join(", ");
      if (o.op === "add") out.push({ label: title, before: "", after: list(o.item) });
      else if (o.op === "remove") out.push({ label: title, before: row ? list(Object.fromEntries(Object.keys(def.fields).filter((k) => bare(row[k]) !== "").map((k) => [k, bare(row[k])]))) : "", after: "Removed" });
      else for (const [k, v] of Object.entries(o.item)) { const d = def.fields[k]; out.push(d ? { label: `${title}, ${d.label}`, before: show(d, bare(row?.[k]), money), after: show(d, v, money) } : { label: `${title}, name`, before: names ? bare(row?.[k]) : "", after: names ? v : "changed" }); }
    }
    now = applyOps(now, [o]);
  }
  return out;
}
/** Every number the AI chose itself, so finxan can flag the ones the person never gave. Relative changes are kept as written. */
export const numbersIn = (call: ToolCall): string[] => Object.entries(call.args).filter(([k]) => k !== "number" && k !== "name").map(([, v]) => String(v).trim().replace(/^[+-]|%$/g, "")).filter((v) => /^\d+(\.\d+)?$/.test(v) && !/^[01]$/.test(v));
/** Fields this draft replaces that a linked sheet or payment service fills in. */
export const linkedFields = (w: RoleData, ops: Op[]): string[] => ops.flatMap((o) => (o.op === "set" && ((w.data as unknown as Row)[o.key] as MoneyInput | undefined)?.source === "connected" ? [numbersFor(w)[o.key]!.label] : []));
