import { cashRead, founderChecks, holdingsRead, investorChecks, ownershipRead, profitRead, readText, type Check, type Read, CURRENCIES, currencySymbol, founderModel, formatDate, formatMoney, formatValue, investorModel, ownerModel, D, type Calc, type Value } from "@finxan/engine";
import { jsPDF } from "jspdf";
import { ROLE_NAME, today, type Workspace } from "./model";

const plainNames = (c: Calc): Calc => ({ ...c, label: c.id === "moic" ? "Times your money (MOIC)" : c.id === "irr" ? "Yearly return (IRR)" : c.label });
export interface ReportSection { title: string; results: Calc[] }
export function reportSections(ws: Workspace): ReportSection[] {
  if (ws.role === "founder") {
    const r = founderModel(ws.data, ws.plan, ws.currency);
    return [{ title: "At today's pace", results: [r.today.netBurn, r.today.runway, r.today.cashOut, r.ownershipNow] }, { title: "With the plan", results: [r.plan.netBurn, r.plan.runway, r.plan.cashOut, r.runwayChange] },
      ...(r.round ? [{ title: "Funding round", results: [r.round.postMoney, r.round.investorPct, r.round.pool, r.ownershipAfter] }] : []), { title: "Exit", results: [r.exitNow, ...(r.round ? [r.exitAfter] : [])] }];
  }
  if (ws.role === "owner") {
    const r = ownerModel(ws.data, ws.plan, ws.currency);
    return [{ title: "Today", results: [r.cash, r.today.revenue, r.today.expenses, r.today.profit, r.today.margin, r.today.breakEven] }, { title: "With the plan", results: [r.plan.revenue, r.plan.expenses, r.plan.profit, r.plan.margin, r.plan.lowest, r.cushion, ...(r.newEmi ? [r.newEmi] : []), ...(r.newInterest ? [r.newInterest] : [])] }];
  }
  const r = investorModel(ws.data.holdings, ws.plan, ws.data.asOf, ws.currency);
  return [{ title: "Portfolio today", results: [r.invested, r.value, r.estimated, r.realised, plainNames(r.moic), plainNames(r.irr)] }, { title: "What-if exit", results: [r.exit.proceeds, plainNames(r.exit.moic), plainNames(r.exit.irr)] }, { title: "Holdings", results: r.holdings.map((h) => ({ ...h.value, label: `${h.holding.company} (${h.holding.status})` })) }];
}

const asRead = (c: Check): Read => ({ id: c.id, tone: c.urgent ? "watch" : "info", text: `${c.title}: ${c.calc.label[0]!.toLowerCase()}${c.calc.label.slice(1)} {0}.`, calcs: [c.calc] });
/** The report's main points in plain words, before any table. */
export function inShort(ws: Workspace): Read[] {
  if (ws.role === "founder") { const r = founderModel(ws.data, ws.plan, ws.currency); return [...founderChecks(ws.data, ws.plan, r, ws.currency).map(asRead), ...ownershipRead(r, ws.plan, ws.currency)]; }
  if (ws.role === "owner") { const r = ownerModel(ws.data, ws.plan, ws.currency); return [...profitRead(ws.data, r, ws.currency, !!ws.simple), ...cashRead(r, ws.currency)]; }
  const r = investorModel(ws.data.holdings, ws.plan, ws.data.asOf, ws.currency); return [...investorChecks(r).map(asRead), ...holdingsRead(r).points.filter((p) => p.id === "best" || p.id === "worst")];
}

/** The PDF's built-in font has few currency signs and no typographic minus, so the rest are written as plain text. */
const plain = (s: string) => CURRENCIES.reduce((t, c) => { const sign = currencySymbol(c).trim(); return /^[\x20-\x7E£¥]+$/.test(sign) ? t : t.replaceAll(sign, `${c} `); }, s).replace(/\u00a0/g, " ").replace(/−/g, "-").replace(/→/g, "to").replace(/÷/g, "/").replace(/ⁿ/g, "^n").replace(/Σ/g, "Sum of").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const full = (v: Value) => (v.kind === "money" ? formatMoney(new D(v.amount), v.currency, "full") : formatValue(v));

export function buildReport(ws: Workspace): ArrayBuffer {
  const pdf = new jsPDF({ unit: "pt", format: "a4" }), L = 52, R = 543, W = R - L; let y = 0;
  const color = (c: string) => pdf.setTextColor(c);
  const room = (h: number) => { if (y + h > 778) { pdf.addPage(); y = 60; } };
  const write = (s: string, size: number, o: { bold?: boolean; tone?: string; gap?: number; x?: number; width?: number } = {}) => { pdf.setFont("helvetica", o.bold ? "bold" : "normal").setFontSize(size); color(o.tone ?? "#14202c"); for (const l of pdf.splitTextToSize(plain(s), o.width ?? W) as string[]) { room(size * 1.4); pdf.text(l, o.x ?? L, y); y += size * 1.4; } y += o.gap ?? 0; };
  // The mark, drawn from the logo's own coordinates.
  const poly = (c: string, pts: [number, number][]) => { const k = 0.085, ox = L - 90 * k, oy = 44 - 82 * k; pdf.setFillColor(c); const [f, ...rest] = pts as [[number, number], ...[number, number][]]; pdf.lines(rest.map(([a, b], i) => [(a - pts[i]![0]) * k, (b - pts[i]![1]) * k]), ox + f[0] * k, oy + f[1] * k, [1, 1], "F", true); };
  poly("#ed8629", [[166, 82], [420, 82], [398, 167], [90, 167]]); poly("#2b90c6", [[90, 198], [243, 198], [90, 376]]); poly("#6eb147", [[255, 230], [379, 230], [358, 315], [248, 315], [248, 407], [230, 425], [94, 425]]);
  y = 62; write("finxan report", 11, { x: L + 40, tone: "#526071" }); y = 108;
  write(ws.name, 22, { bold: true, gap: 2 }); write(`${ROLE_NAME[ws.role]} workspace in ${ws.currency}. Created ${formatDate(today())} from numbers dated ${formatDate(ws.data.asOf)}.`, 10, { tone: "#526071", gap: 6 });
  if (ws.isSample) { pdf.setFillColor("#fdf0e3").rect(L, y - 4, W, 24, "F"); y += 11; write("SAMPLE DATA. These numbers are invented and describe no real company.", 10, { bold: true, tone: "#9a4700", x: L + 10, gap: 12 }); }
  const short = inShort(ws); if (short.length) { y += 10; write("In short", 14, { bold: true, gap: 4 }); short.forEach((r) => write(`-  ${readText(r)}`, 10.5, { gap: 3 })); }
  const sections = reportSections(ws), notes = new Set<string>();
  for (const s of sections) {
    room(70); y += 10; write(s.title, 14, { bold: true, gap: 2 });
    for (const c of s.results) {
      room(46); pdf.setDrawColor("#dce2e8").line(L, y - 9, R, y - 9); y += 4; const at = y;
      pdf.setFont("helvetica", "bold").setFontSize(11); color("#14202c"); const v = plain(full(c.value)); pdf.text(v, R, at, { align: "right" });
      write(c.label, 11, { width: W - pdf.getTextWidth(v) - 20 }); if (c.formula) write(c.formula, 8.5, { tone: "#526071" }); write(c.working, 8.5, { tone: "#526071", gap: 7 }); c.assumptions.forEach((a) => notes.add(a));
    }
  }
  const used = new Map<string, string>();
  for (const c of sections.flatMap((s) => s.results)) for (const i of c.inputs) if (i.source !== "calculated") used.set(`${i.label}|${full(i.value)}`, `${i.source[0]!.toUpperCase()}${i.source.slice(1)}`);
  room(80); y += 12; write("Numbers used, and where they came from", 14, { bold: true, gap: 4 });
  for (const [k, source] of used) { const [label, v] = k.split("|") as [string, string]; room(16); const at = y; pdf.setFont("helvetica", "normal").setFontSize(9); color("#14202c"); pdf.text(plain(v), 440, at, { align: "right" }); color("#526071"); pdf.text(source, R, at, { align: "right" }); write(label, 9, { width: 280, gap: 2 }); }
  room(80); y += 12; write("What these results assume", 14, { bold: true, gap: 4 }); notes.forEach((n) => write(`-  ${n}`, 9, { gap: 2 }));
  room(26); y += 10; write("Calculated by finxan from the inputs shown. This is not financial, tax or investment advice.", 9, { tone: "#526071" });
  const pages = pdf.getNumberOfPages(); for (let i = 1; i <= pages; i++) { pdf.setPage(i).setFontSize(8.5); pdf.setFont("helvetica", "normal"); color("#526071"); pdf.text(`${plain(ws.name)}, page ${i} of ${pages}`, R, 812, { align: "right" }); }
  return pdf.output("arraybuffer");
}
