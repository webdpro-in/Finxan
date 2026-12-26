import type { Option } from "@finxan/engine";
import { short, keyResults, systemPrompt, type RoleData } from "./ai";

/** Copies a workspace without the names of people, customers, suppliers, companies or saved options. */
export function withoutNames(w: RoleData): RoleData {
  const plain = <P,>(list?: Option<P>[]) => list?.map((o, i) => ({ id: `option-${i + 1}`, name: `Option ${i + 1}`, plan: o.plan }));
  if (w.role === "founder") return { ...w, options: plain(w.options), data: { ...w.data, hires: w.data.hires.map((h, i) => ({ ...h, role: `Hire ${i + 1}` })), holders: w.data.holders.map((h, i) => ({ ...h, name: h.me ? "Me" : `Owner ${i + 1}` })) } };
  if (w.role === "owner") return { ...w, options: plain(w.options), data: { ...w.data, loans: w.data.loans.map((l, i) => ({ ...l, name: `Loan ${i + 1}` })), receivables: w.data.receivables.map((b, i) => ({ ...b, party: `Customer ${i + 1}` })), payables: w.data.payables.map((b, i) => ({ ...b, party: `Supplier ${i + 1}` })) } };
  return { ...w, data: { ...w.data, holdings: w.data.holdings.map((h, i) => ({ ...h, company: `Company ${i + 1}` })) } };
}

/** The file the Claude add-on reads, when the person has turned sharing on. */
export interface Shared { version: 1; savedAt: string; sample: boolean; workspace: RoleData }
export const toShared = (w: RoleData, sample: boolean, savedAt: string): string => JSON.stringify({ version: 1, savedAt, sample, workspace: withoutNames(w) } satisfies Shared);

/** Text a person can paste into any chat. It holds results and plan settings, never names. */
export function chatSummary(w: RoleData, question: string): string {
  return `${systemPrompt(w.role).split("\n").filter((l) => !l.startsWith("You can prepare")).join("\n")}\nThere are no tools in this chat, so only use the numbers below.\n\nQuestion: ${question.trim() || "Explain these results in plain words. What should I understand first?"}\n\nMy results from finxan:\n${keyResults(w).map(short).map((r) => `- ${r.result}: ${r.value}${r.formula ? ` (${r.formula})` : ""}`).join("\n")}\n\nPlan settings: ${JSON.stringify(w.plan)}`;
}
