import { calc, f, ref } from "./calc";
import { D, money } from "./money";
import { EngineError, type Calc, type Currency, type Source } from "./types";

export interface PaymentRecord {
  provider: "stripe" | "razorpay";
  /** Provider's own id. Together with the provider it makes a record unique. */
  id: string;
  kind: "payment" | "refund" | "fee" | "other";
  /** Major units. Refunds and fees are positive amounts. */
  amount: string;
  /** Fee charged on this record, already in the same currency. */
  fee: string;
  /** ISO 4217. Can be a currency the app does not show elsewhere. */
  currency: string;
  date: string;
}

/** Totals for one calendar month (YYYY-MM) in one currency. Other currencies are counted, never added in. */
export function paymentMonth(records: PaymentRecord[], month: string, currency: Currency, source: Source) {
  const inMonth = records.filter((r) => r.date.startsWith(month));
  const rows = inMonth.filter((r) => r.currency === currency);
  const sum = (kind: PaymentRecord["kind"]) => rows.filter((r) => r.kind === kind).reduce((s, r) => s.plus(r.amount), new D(0));
  const gross = sum("payment"), refunds = sum("refund");
  const fees = rows.reduce((s, r) => s.plus(r.fee), sum("fee"));
  const revenue: Calc = calc("payment-revenue", "Payments less refunds", "Payments received − refunds", () => {
    const v = money(gross.minus(refunds), currency);
    return {
      value: v,
      working: `${f(money(gross, currency))} − ${f(money(refunds, currency))} = ${f(v)}`,
      inputs: [ref("Payments", money(gross, currency), source), ref("Refunds", money(refunds, currency), source)],
      assumptions: ["This is money collected, which can differ from revenue in your accounts.", "Provider fees belong in your expenses, so they are not taken off here.", "Sales collected any other way are not included."],
    };
  });
  const sales = rows.filter((r) => r.kind === "payment").length;
  const average: Calc = calc("average-sale", "Average sale", "(Payments received − refunds) ÷ number of payments", () => {
    if (!sales) throw new EngineError("missing", "No payments in this month");
    const v = money(gross.minus(refunds).div(sales).toDecimalPlaces(2), currency);
    return { value: v, working: `${f(money(gross.minus(refunds), currency))} ÷ ${sales} = ${f(v)}`, inputs: [ref("Payments less refunds", money(gross.minus(refunds), currency)), ref("Number of payments", { kind: "number", value: String(sales) }, source)], assumptions: ["Rounded to two decimals."] };
  });
  return { average, sales, gross: money(gross, currency), refunds: money(refunds, currency), fees: money(fees, currency), revenue, count: rows.length, skippedOtherCurrency: inMonth.length - rows.length };
}
