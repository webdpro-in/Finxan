import { D, currenciesIn, parseAmount, type Currency, type Holding } from "@finxan/engine";
import { holdingsCsv, type Imported } from "./csv";

/** A spreadsheet as read from disk, Google or Microsoft. Cells are plain text and are treated as data only. */
export interface Book { kind: "file" | "google" | "microsoft"; name: string; modified: string; sheets: { name: string; rows: string[][] }[] }
export interface CellRef { sheet: string; row: number; col: number }
/** The number's cell, plus the label beside it, so a moved row is noticed instead of read as the wrong number. */
export interface Pick extends CellRef { label?: { text: string; row: number; col: number } }
export type Scale = "1" | "1000" | "100000" | "1000000" | "10000000";
export interface SheetLink {
  kind: Book["kind"]; name: string; modified: string; lastSync: string;
  /** For founders and owners: which cell feeds which number. */
  cells: Record<string, Pick>; scale: Scale;
  /** For investors: the sheet with one row per holding. */
  table?: { sheet: string; fraction: boolean; skipped: number; ids: Record<string, string> };
}
export interface SheetField { id: string; label: string; words: string[]; money: boolean }

const F = (id: string, label: string, words: string[], money = true): SheetField => ({ id, label, words, money });
const CASH = ["cash in bank", "cash balance", "bank balance", "closing balance", "cash today", "cash"];
export const SHEET_FIELDS: Record<"founder" | "owner" | "simple", SheetField[]> = {
  founder: [F("cash", "Cash in the bank", CASH), F("revenue", "Monthly revenue", ["monthly revenue", "total revenue", "revenue", "total income", "income", "sales"]), F("expenses", "Monthly expenses", ["monthly expenses", "total expenses", "expenses", "total costs", "costs", "spend"])],
  simple: [F("price", "Sales a month", ["monthly sales", "total sales", "sales", "revenue", "income"]), F("fixedCosts", "Costs a month", ["monthly costs", "total costs", "total expenses", "expenses", "costs"]), F("cash", "Cash today", CASH)],
  owner: [F("price", "Price per sale", ["price per unit", "selling price", "average price", "price"]), F("units", "Sales a month", ["units sold", "units per month", "units", "quantity", "orders"], false), F("unitCost", "Cost per sale", ["cost per unit", "unit cost", "cost per sale"]), F("fixedCosts", "Fixed costs a month", ["fixed costs", "monthly fixed costs", "overheads"]), F("cash", "Cash today", CASH)],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const cellName = (c: CellRef): string => { let n = c.col + 1, s = ""; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return `${s}${c.row + 1}`; };
const at = (b: Book, c: CellRef) => (b.sheets.find((s) => s.name === c.sheet)?.rows[c.row]?.[c.col] ?? "").trim();
const isNumber = (t: string) => /\d/.test(t) && !t.startsWith("#") && !/^\d{4}-\d{2}-\d{2}$/.test(t) && parseAmount(t) !== null;

/** The nearest words to the left of a number, or above it. */
export function labelFor(b: Book, c: CellRef): Pick["label"] {
  const rows = b.sheets.find((s) => s.name === c.sheet)?.rows ?? [];
  const words = (row: number, col: number) => { const t = (rows[row]?.[col] ?? "").trim(); return /[a-z]/i.test(t) && !isNumber(t) && !t.startsWith("#") ? { text: t, row, col } : undefined; };
  for (let col = c.col - 1; col >= 0; col--) { const l = words(c.row, col); if (l) return l; }
  for (let row = c.row - 1; row >= 0; row--) { const l = words(row, c.col); if (l) return l; }
  return undefined;
}

/** Offers a cell for a number by its label. It's only a suggestion: the person confirms every one. */
export function suggest(b: Book, f: SheetField): Pick | null {
  for (const word of f.words) for (const exact of [true, false]) for (const s of b.sheets) for (let row = 0; row < s.rows.length; row++) {
    const line = s.rows[row]!;
    for (let col = 0; col < line.length; col++) {
      const t = norm(line[col]!);
      if (!(exact ? t === word : ` ${t} `.includes(` ${word} `))) continue;
      const right = line.findIndex((v, i) => i > col && isNumber(v.trim()));
      const spot = right >= 0 ? { sheet: s.name, row, col: right } : isNumber((s.rows[row + 1]?.[col] ?? "").trim()) ? { sheet: s.name, row: row + 1, col } : null;
      if (spot) return withLabel(b, spot);
    }
  }
  return null;
}
export const withLabel = (b: Book, c: CellRef): Pick => { const label = labelFor(b, c); return { sheet: c.sheet, row: c.row, col: c.col, ...(label ? { label } : {}) }; };

/** Finds the cell again after rows or columns were added. Gives up instead of guessing. */
function relocate(b: Book, p: Pick, name: string): Pick {
  const sheet = b.sheets.find((s) => s.name === p.sheet);
  if (!sheet) throw new Error(`The sheet “${p.sheet}” is gone. Choose your cells again.`);
  if (!p.label || at(b, { ...p.label, sheet: p.sheet }) === p.label.text) return p;
  const found = sheet.rows.flatMap((r, row) => r.flatMap((v, col) => (v.trim() === p.label!.text ? [{ row, col }] : [])));
  if (found.length !== 1) throw new Error(`“${p.label.text}” isn’t beside ${name.toLowerCase()} any more. Choose that cell again.`);
  const moved = found[0]!, label = { text: p.label.text, ...moved };
  return { sheet: p.sheet, row: p.row + moved.row - p.label.row, col: p.col + moved.col - p.label.col, label };
}

/** Plain decimal text for one number, or a clear reason why the cell can't be used. */
export function readNumber(b: Book, p: CellRef, f: SheetField, currency: Currency, scale: Scale = "1"): string {
  const raw = at(b, p), where = `Cell ${cellName(p)}`;
  if (!raw) throw new Error(`${where} is empty. ${f.label} needs a number.`);
  if (raw.startsWith("#")) throw new Error(`${where} has a spreadsheet error. Fix it in the sheet, then sync again.`);
  const named = currenciesIn(raw);
  if (f.money && named.length && !named.includes(currency)) throw new Error(`${where} isn’t in ${currency}, which this workspace uses.`);
  const v = isNumber(raw) ? parseAmount(raw) : null;
  if (v === null) throw new Error(`${where} says “${raw.slice(0, 30)}”, which isn’t a number.`);
  if (v.startsWith("-")) throw new Error(`${where} is below zero. ${f.label} needs 0 or more.`);
  return f.money ? new D(v).times(scale).toFixed() : v;
}

export function readCells(b: Book, link: Links, fields: SheetField[], currency: Currency): { cells: SheetLink["cells"]; values: Record<string, string> } {
  const cells: SheetLink["cells"] = {}, values: Record<string, string> = {};
  for (const f of fields) {
    const p = link.cells[f.id]; if (!p) continue;
    cells[f.id] = relocate(b, p, f.label);
    values[f.id] = readNumber(b, cells[f.id]!, f, currency, link.scale);
  }
  return { cells, values };
}
type Links = { cells: SheetLink["cells"]; scale: Scale };

const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;
/** Reads a table of holdings. Rows above the headings are ignored. */
export function readHoldings(b: Book, sheet: string, fraction: boolean, currency: Currency, newId: () => string, ids: Record<string, string> = {}): Imported<Holding> & { ids: Record<string, string> } {
  const rows = b.sheets.find((s) => s.name === sheet)?.rows;
  if (!rows) throw new Error(`The sheet “${sheet}” is gone. Choose it again.`);
  const top = rows.findIndex((r) => r.some((c) => norm(c) === "company"));
  if (top < 0) throw new Error("This sheet needs a heading row with company, invested and date.");
  const width = Math.max(...rows.slice(top).map((r) => r.length)), own = rows[top]!.findIndex((c) => ["ownership pct", "ownership"].includes(norm(c)));
  const lines = rows.slice(top).map((r, i) => Array.from({ length: width }, (_, k) => { const v = r[k] ?? ""; return i > 0 && k === own && fraction && /^\d*\.?\d+$/.test(v) ? new D(v).times(100).toFixed() : v; }));
  const out = holdingsCsv(lines.map((r) => r.map((c, i) => quote(r === lines[0] && i === own ? "ownership_pct" : c)).join(",")).join("\n"), currency, newId);
  const kept: Record<string, string> = {}, seen = new Map<string, number>();
  const live = <T extends { source: string }>(m: T): T => ({ ...m, source: "connected" });
  return {
    skipped: out.skipped, ids: kept,
    rows: out.rows.map((h) => {
      const base = `${h.company}|${h.date}`, n = seen.get(base) ?? 0, key = n ? `${base}|${n}` : base; seen.set(base, n + 1);
      const id = ids[key] ?? h.id; kept[key] = id;
      return { ...h, id, invested: live(h.invested), ownershipPct: live(h.ownershipPct), valuation: live(h.valuation), ...(h.proceeds ? { proceeds: live(h.proceeds) } : {}) };
    }),
  };
}
