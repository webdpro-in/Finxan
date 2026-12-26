import { D, founderModel, formatMoney, investorModel, ownerModel, parseAmount, type Calc, type FounderScenario, type InvestorScenario, type OwnerScenario } from "@finxan/engine";
import type { RoleData } from "./ai";
import type { Instant } from "./instant";
import { tell } from "./speech";

const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** "two million" becomes "2 million", "twenty five percent" becomes "25%", and "half a million" becomes "0.5 million". */
const digits = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\bhalf a (?=million|billion|crore|lakh)/g, "0.5 ").replace(/\b(\w+) and a half (?=million|billion|crore|lakh)/g, (m, w: string) => { const n = SMALL.indexOf(w); return n > 0 ? `${n}.5 ` : m; }).replace(/\ba (?=million|billion|crore|lakh|thousand|hundred)/g, "1 ")
  .replace(new RegExp(`\\b(${Object.keys(TENS).join("|")})(?:[- ](${SMALL.slice(1, 10).join("|")}))?\\b`, "g"), (_, t: string, o?: string) => String(TENS[t]! + (o ? SMALL.indexOf(o) : 0)))
  .replace(new RegExp(`\\b(${SMALL.join("|")})\\b`, "g"), (w) => String(SMALL.indexOf(w))).replace(/\b(\d+) hundred thousand\b/g, "$100 thousand").replace(/\b(\d+) hundred\b/g, "$100").replace(/\s*(?:percent|per cent)\b/g, "%");

const PCT = /(\d+(?:\.\d+)?)\s*%/, DOWN = /\b(cut|cuts|drop|drops|fall|falls|fell|lower|lowers|reduce|reduces|decrease|decreases|less|down|lose|shrink|shrinks|save)\b/;
const pct = (s: string) => { const m = PCT.exec(s); return m ? new D(m[1]!).times(DOWN.test(s) ? -1 : 1).toFixed() : null; };
/** The first amount of money in a clause: "$2 million", "50k", "40,000". Percentages, people, months and years aren't money. */
function money(s: string): string | null {
  for (const m of s.matchAll(/[^\s\d.,]{0,3}?\s?(\d[\d.,]*)\s*(thousand|million|billion|trillion|lakhs?|lacs?|crores?|cr|bn|tn|[kmbt])?\b(\s*(?:%|people|person|hires?|engineers?|developers?|designers?|staff|employees|months?|years?|x\b|times))?/g)) {
    if (m[3] || (s[m.index + m[0].length] === "%")) continue;
    const v = parseAmount(`${m[1]!.replace(/[.,]$/, "")} ${m[2] ?? ""}`.trim());
    if (v && +v > 0) return v;
  }
  return null;
}
const signed = (n: string) => (n.startsWith("-") ? `${n.slice(1)}% lower` : `${n}% higher`);

interface Heard { next: RoleData; said: string[] }
/** Works out a spoken or typed what-if with fixed rules, so it needs no AI. Null when it isn't sure of any part. */
export function understand(text: string, w: RoleData): Heard | null {
  const parts = digits(text).replace(/[?!]/g, " ").split(/\b(?:and|then|also|but)\b|,(?!\d)|;/).map((s) => s.trim()).filter((s) => /\d|half|double|don't|do not|\bno\b|without|never/.test(s)), said: string[] = [];
  const show = (v: string) => formatMoney(new D(v), w.currency), data = structuredClone(w.data) as RoleData["data"], plan: Record<string, string> = {};
  if (!parts.length) return null;
  for (const s of parts) {
    const p = pct(s), m = money(s), done = said.length;
    if (w.role === "founder") {
      const d = data as typeof w.data;
      const scale = (k: "revenue" | "expenses", word: string) => { if (p && /^\d+(\.\d+)?$/.test(d[k].amount)) { d[k] = { ...d[k], amount: new D(d[k].amount).times(new D(100).plus(p)).div(100).toFixed(), source: "assumed" }; said.push(`${word} were ${signed(p)}`); } };
      const people = /(\d+)\s*(?:more |new |extra )?(?:people|person|hires?|engineers?|developers?|designers?|staff|employees)/.exec(s) ?? (/\b(?:hire|add|recruit)\b/.test(s) && !m ? /(\d+)/.exec(s) : null);
      if (/(don't|do not|never|without|\bno\b).*(raise|raising|round|fund)/.test(s)) { plan.raise = "0"; plan.poolPct = "0"; said.push("you didn’t raise"); }
      else if (/\b(cost|costs|expense|expenses|spend|spending|burn)\b/.test(s) && p) scale("expenses", "costs");
      else if (/\b(revenue|sales|income)\b/.test(s) && /\b(grow|grows|growth)\b/.test(s) && /month/.test(s) && p) { plan.growthPct = p; said.push(`revenue grew ${p}% a month`); }
      else if (/\b(revenue|sales|income)\b/.test(s) && p) scale("revenue", "revenue");
      else if (people && +people[1]! > 0 && +people[1]! <= 500) { plan.extraHires = people[1]!; said.push(`you hired ${people[1]} more ${people[1] === "1" ? "person" : "people"}`); }
      else if (/\b(raise|raising|raised|round|funding)\b/.test(s) && m) { plan.raise = m; said.push(`you raised ${show(m)}`); }
    } else if (w.role === "owner") {
      if (/\bprices?\b/.test(s) && p) { plan.pricePct = p; said.push(`prices were ${signed(p)}`); }
      else if (/\b(costs?|expenses?)\b/.test(s) && p) { plan.costPct = p; said.push(`costs were ${signed(p)}`); }
      else if (/\b(sales|sell|customers|orders|revenue)\b/.test(s) && p) { plan.volumePct = p; said.push(`you sold ${p.startsWith("-") ? `${p.slice(1)}% less` : `${p}% more`}`); }
      else if (/\b(borrow|borrowed|loan)\b/.test(s) && m) { plan.newLoan = m; said.push(`you borrowed ${show(m)}`); }
      else if (/\b(hire|employ)\b/.test(s) && m) { plan.hireCost = m; said.push(`you hired someone at ${show(m)} a month`); }
      else if (/\b(buy|bought|spend|spent|purchase|machine|equipment)\b/.test(s) && m) { plan.purchase = m; said.push(`you spent ${show(m)}`); }
    } else {
      const x = /(\d+(?:\.\d+)?)\s*(?:x\b|times)/.exec(s), y = /(\d+(?:\.\d+)?)\s*years?/.exec(s), q = PCT.exec(s);
      if (/\bdouble/.test(s)) { plan.exitMultiple = "2"; said.push("they sold for 2x today’s value"); }
      if (x) { plan.exitMultiple = x[1]!; said.push(`they sold for ${x[1]}x today’s value`); }
      if (y && +y[1]! > 0 && +y[1]! <= 50) { plan.exitYears = y[1]!; said.push(`it took ${y[1]} ${y[1] === "1" ? "year" : "years"}`); }
      if (/\bhalf\b/.test(s) && /\b(lose|lost|loss)\b/.test(s)) { plan.lossPct = "50"; said.push("half the value were lost"); }
      else if (q && +q[1]! <= 100 && /dilut/.test(s)) { plan.dilutionPct = q[1]!; said.push(`later rounds took ${q[1]}%`); }
      else if (q && +q[1]! <= 100 && /\b(lose|lost|loss)\b/.test(s)) { plan.lossPct = q[1]!; said.push(`${q[1]}% of the value were lost`); }
    }
    // A part it can't follow would make the whole answer wrong, so it gives up instead.
    if (said.length === done) return null;
  }
  return said.length ? { next: { ...w, data, plan: { ...w.plan, ...plan } } as RoleData, said } : null;
}

/** Answers a what-if by itself, in English. It repeats what it understood, so a mishearing is easy to spot. */
export function whatIf(text: string, w: RoleData): Instant | null {
  const h = understand(text, w);
  if (!h) return null;
  const n = h.next, said = h.said.map((s, i) => (i && s.startsWith("you ") && h.said[i - 1]!.startsWith("you ") ? s.slice(4) : s)), lead = `If ${said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : said[0]}, `, as = (c: Calc, label: string): Calc => ({ ...c, label });
  let calcs: Calc[], line: (t: string[]) => string;
  if (n.role === "founder" && w.role === "founder") {
    const a = founderModel(n.data, n.plan as FounderScenario, n.currency), b = founderModel(w.data, w.plan, w.currency);
    calcs = [as(a.plan.runway, "Runway with this"), as(b.plan.runway, "Runway with your plan"), as(a.ownershipAfter, "You would own")];
    line = ([x, y, z]) => (x === y ? `your cash would still last ${x}. You would own ${z}.` : `your cash would last ${x}, compared with ${y} in your plan. You would own ${z}.`);
  } else if (n.role === "owner" && w.role === "owner") {
    const a = ownerModel(n.data, n.plan as OwnerScenario, n.currency), b = ownerModel(w.data, w.plan, w.currency);
    calcs = [as(a.plan.profit, "Profit with this"), as(b.plan.profit, "Profit with your plan"), as(a.plan.lowest, "Lowest cash with this")];
    line = ([x, y, z]) => (x === y ? `monthly profit would stay at ${x}. Your lowest cash would be ${z}.` : `monthly profit would be ${x}, compared with ${y} in your plan. Your lowest cash would be ${z}.`);
  } else if (n.role === "investor") {
    const a = investorModel(n.data.holdings, n.plan as InvestorScenario, n.data.asOf, n.currency);
    calcs = [as(a.exit.proceeds, "You would receive"), as(a.exit.moic, "Times your money")];
    line = ([x, y]) => `you would receive ${x} in total. That is ${y} what you invested. It’s a what-if, not a prediction.`;
  } else return null;
  const parts = calcs.map((c) => tell(c.value, "a"));
  if (parts.some((p) => p === null)) return null;
  return { text: lead + line(parts as string[]), calculations: calcs, topic: null };
}
