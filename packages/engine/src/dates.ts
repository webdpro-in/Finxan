import { D, type Dec } from "./money";
import { EngineError } from "./types";

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86_400_000;

/** All dates are plain calendar days, handled in UTC so time zones cannot shift them. */
export function parseDate(iso: string, label = "Date"): Date {
  const m = ISO.exec(iso);
  if (!m) throw new EngineError(iso ? "invalid" : "missing", iso ? `${label} must look like 2026-01-31` : `Add ${label}`);
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  if (toISO(d) !== iso) throw new EngineError("invalid", `${label} is not a real date`);
  return d;
}
export const toISO = (d: Date): string => d.toISOString().slice(0, 10);

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Adds whole months, clamping to the last day (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(iso: string, count: number): string {
  const d = parseDate(iso);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + count;
  const y = Math.floor(total / 12);
  const m = total - y * 12;
  return toISO(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), daysInMonth(y, m)))));
}

/** Adds fractional months: whole months first, then the same share of the next month, rounded down. */
export function addFractionalMonths(iso: string, value: Dec): string {
  const whole = value.floor();
  const start = addMonths(iso, whole.toNumber());
  const span = daysBetween(start, addMonths(iso, whole.toNumber() + 1));
  const extra = value.minus(whole).times(span).floor().toNumber();
  return toISO(new Date(parseDate(start).getTime() + extra * DAY));
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / DAY);

/** Whole years plus leftover days over 365, so a five-year hold is exactly 5. */
export function yearsBetween(from: string, to: string): Dec {
  if (from > to) return yearsBetween(to, from).negated();
  let years = +to.slice(0, 4) - +from.slice(0, 4);
  while (years > 0 && addMonths(from, years * 12) > to) years--;
  return new D(daysBetween(addMonths(from, years * 12), to)).div(365).plus(years);
}

/** Month number (1 = the month starting at `asOf`) a date falls in. Past dates land in month 1. */
export function monthIndex(asOf: string, iso: string): number {
  parseDate(iso);
  let m = 1;
  while (m < 1200 && addMonths(asOf, m) <= iso) m++;
  return m;
}
