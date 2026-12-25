import { convert, D, parseDate, toISO, type Currency, type FxRate, type Holding, type PaymentRecord } from "@finxan/engine";

/** RFC 4180 style parser: quotes, escaped quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const key = (h: string) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function table(text: string): { get: (row: string[], ...names: string[]) => string; has: (...n: string[]) => boolean; rows: string[][] } {
  const [head = [], ...rows] = parseCsv(text);
  const keys = head.map(key);
  const at = (names: string[]) => keys.findIndex((k) => names.includes(k));
  return { rows, has: (...n) => at(n) >= 0, get: (row, ...n) => { const i = at(n); return i < 0 ? "" : (row[i] ?? "").trim(); } };
}

/** Plain decimal text, or null. Commas and currency signs are removed. */
function plain(text: string): string | null {
  const t = text.replace(/[,₹$%\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? t : null;
}

/** 2026-01-31, 31/01/2026, 31-01-2026 (day first) or unix seconds. */
export function readDate(text: string): string | null {
  const t = text.trim();
  try {
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    if (m) return toISO(parseDate(m[0]));
    m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t);
    if (m) return toISO(parseDate(`${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`));
    if (/^\d{10}$/.test(t)) return toISO(new Date(+t * 1000));
  } catch { /* not a real date */ }
  return null;
}

export interface Imported<T> { rows: T[]; skipped: { line: number; reason: string }[] }

/** Reads a Razorpay payments export. Names, emails and phone numbers in the file are never read. */
export function razorpayCsv(text: string, unit: "rupees" | "paise"): Imported<PaymentRecord> {
  const t = table(text);
  if (!t.has("id", "payment_id") || !t.has("amount") || !t.has("created_at", "created_on", "date", "payment_date")) {
    throw new Error("This file needs id, amount and created_at columns. Export Payments from the Razorpay Dashboard and try again.");
  }
  const out: Imported<PaymentRecord> = { rows: [], skipped: [] };
  const major = (v: string) => (unit === "paise" ? new D(v).div(100).toFixed() : v);
  t.rows.forEach((row, i) => {
    const skip = (reason: string) => out.skipped.push({ line: i + 2, reason });
    const status = t.get(row, "status", "payment_status").toLowerCase();
    if (status && !["captured", "refunded", "partially_refunded"].includes(status)) return skip(`Not a completed payment (${status.slice(0, 20)})`);
    const id = t.get(row, "id", "payment_id"), amount = plain(t.get(row, "amount")), date = readDate(t.get(row, "created_at", "created_on", "date", "payment_date"));
    if (!id) return skip("No payment id");
    if (!amount || amount.startsWith("-")) return skip("Amount is not a number");
    if (!date) return skip("Date is not readable");
    const currency = (t.get(row, "currency") || "INR").toUpperCase();
    // Razorpay's fee already includes GST, so the tax column is not added again.
    const fee = plain(t.get(row, "fee", "fees")) ?? "0";
    out.rows.push({ provider: "razorpay", id, kind: "payment", amount: major(amount), fee: major(fee), currency, date });
    const refunded = plain(t.get(row, "amount_refunded", "refund_amount", "refunded_amount"));
    if (refunded && +refunded > 0) out.rows.push({ provider: "razorpay", id: `${id}:refund`, kind: "refund", amount: major(refunded), fee: "0", currency, date });
  });
  return out;
}

export const HOLDINGS_TEMPLATE =
  "company,invested,date,ownership_pct,valuation,valuation_date,status,proceeds,proceeds_date,currency,fx_rate,fx_date\n" +
  "Example Co,1000000,2023-04-01,1.5,120000000,2025-06-30,estimated,,,INR,,\n";

export function holdingsCsv(text: string, workspace: Currency, newId: () => string): Imported<Holding> {
  const t = table(text);
  for (const need of ["company", "invested", "date"]) if (!t.has(need)) throw new Error(`This file needs a "${need}" column. Download the template to see the format.`);
  const out: Imported<Holding> = { rows: [], skipped: [] };
  t.rows.forEach((row, i) => {
    const skip = (reason: string) => out.skipped.push({ line: i + 2, reason });
    const company = t.get(row, "company").slice(0, 80), invested = plain(t.get(row, "invested")), date = readDate(t.get(row, "date"));
    if (!company) return skip("No company name");
    if (!invested || invested.startsWith("-")) return skip("Invested amount is not a number");
    if (!date) return skip("Investment date is not readable");
    const currency = (t.get(row, "currency") || workspace).toUpperCase();
    if (currency !== "INR" && currency !== "USD") return skip(`${currency.slice(0, 5)} is not supported yet. Use INR or USD`);
    const status = t.get(row, "status").toLowerCase() || "estimated";
    if (status !== "estimated" && status !== "realised" && status !== "realized") return skip("Status must be estimated or realised");
    const realised = status !== "estimated";
    const own = plain(t.get(row, "ownership_pct", "ownership")), val = plain(t.get(row, "valuation", "latest_valuation")), vd = readDate(t.get(row, "valuation_date"));
    const back = plain(t.get(row, "proceeds")), bd = readDate(t.get(row, "proceeds_date"));
    if (!realised && (!own || !val || !vd)) return skip("Held companies need ownership_pct, valuation and valuation_date");
    if (realised && (!back || !bd)) return skip("Realised holdings need proceeds and proceeds_date");
    let fx: FxRate | undefined;
    if (currency !== workspace) {
      const rate = plain(t.get(row, "fx_rate")), fd = readDate(t.get(row, "fx_date"));
      if (!rate || !fd) return skip(`${currency} holdings need fx_rate and fx_date`);
      fx = { from: currency, to: workspace, rate, date: fd };
      try { convert(new D(1), currency, workspace, fx); } catch (e) { return skip((e as Error).message); }
    }
    const m = (amount: string) => ({ amount, currency: currency as Currency, source: "imported" as const });
    out.rows.push({
      id: newId(), company, invested: m(invested), date, ownershipPct: { value: own ?? "0", source: "imported" }, valuation: m(val ?? "0"), valuationDate: vd ?? date,
      status: realised ? "realised" : "estimated", ...(realised ? { proceeds: m(back!), proceedsDate: bd! } : {}), ...(fx ? { fx } : {}),
    });
  });
  return out;
}
