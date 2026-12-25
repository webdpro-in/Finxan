import { D, type PaymentRecord } from "@finxan/engine";
import { razorpayCsv } from "./csv";

export interface Reply { status: number; retryAfter?: number | null; body: unknown }
export type StripeGet = (resource: "balance_transactions" | "subscriptions", query: [string, string][]) => Promise<Reply>;

export interface SyncState {
  /** Newest record from the last finished sync, in unix seconds. */
  newest: number | null;
  /** Set while a sync is unfinished, so the next one resumes here. */
  resume: { after: string; since: number; newest: number } | null;
  lastSync: string | null;
  activeSubscriptions: number | null;
}
export const NEW_STATE: SyncState = { newest: null, resume: null, lastSync: null, activeSubscriptions: null };
export interface Page { records: PaymentRecord[]; state: SyncState }

/**
 * Both providers only ever read. There is deliberately no method that could create a charge, refund, payout or transfer.
 */
export interface PaymentProvider<Input> {
  id: PaymentRecord["provider"];
  name: string;
  /** Yields pages. Save each page with its state before asking for the next. */
  read(input: Input, state: SyncState): AsyncGenerator<Page>;
}

export function checkStripeKey(key: string): string | null {
  const k = key.trim();
  if (/^rk_(live|test)_\w+$/.test(k)) return null;
  if (/^sk_/.test(k)) return "This is a full secret key. It can move money, so finxan won't accept it. Create a restricted key with read access instead.";
  if (/^pk_/.test(k)) return "This is a publishable key. It can't read payments. Create a restricted key with read access instead.";
  return "Restricted Stripe keys start with rk_live_ or rk_test_.";
}

const ZERO_DECIMAL = new Set("BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF UGX VND VUV XAF XOF XPF".split(" "));
const THREE_DECIMAL = new Set("BHD JOD KWD OMR TND".split(" "));
export const fromMinor = (minor: number, currency: string): string =>
  new D(minor).div(ZERO_DECIMAL.has(currency) ? 1 : THREE_DECIMAL.has(currency) ? 1000 : 100).toFixed();

const KIND: Record<string, PaymentRecord["kind"]> = {
  charge: "payment", payment: "payment", refund: "refund", payment_refund: "refund", stripe_fee: "fee", tax_fee: "fee", adjustment: "other", refund_failure: "other", payment_failure_refund: "refund",
};
interface Txn { id: string; type: string; amount: number; fee: number; currency: string; created: number }

/** Keeps six fields. Descriptions, names and emails are dropped here and never stored. */
function toRecord(t: Txn): PaymentRecord | null {
  const kind = KIND[t.type];
  if (!kind) return null; // Payouts and transfers move your own money, so they are not sales.
  const currency = t.currency.toUpperCase();
  return { provider: "stripe", id: t.id, kind, amount: fromMinor(Math.abs(t.amount), currency), fee: fromMinor(t.fee, currency), currency, date: new Date(t.created * 1000).toISOString().slice(0, 10) };
}

export interface StripeOptions { now?: () => number; sleep?: (ms: number) => Promise<void>; months?: number }

export function stripeProvider(o: StripeOptions = {}): PaymentProvider<StripeGet> {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));

  async function get(call: StripeGet, resource: Parameters<StripeGet>[0], query: [string, string][]) {
    for (let attempt = 0; ; attempt++) {
      const r = await call(resource, query);
      if (r.status === 200) return r.body as { data: unknown[]; has_more: boolean };
      if ((r.status === 429 || r.status >= 500) && attempt < 5) {
        await sleep(Math.min(60_000, r.retryAfter ? r.retryAfter * 1000 : 1000 * 2 ** attempt));
        continue;
      }
      if (r.status === 401) throw new Error("Stripe didn't accept this key. It may have been deleted or expired. Create a new restricted key and connect again.");
      if (r.status === 403) throw new Error(`This key can't read ${resource === "subscriptions" ? "subscriptions" : "balance transactions"}. Edit the key in Stripe and set that permission to Read.`);
      if (r.status === 429) throw new Error("Stripe is asking us to slow down. What was imported is saved. Try Sync now again in a few minutes.");
      throw new Error(`Stripe answered with an error (${r.status}). What was imported is saved. Try again later.`);
    }
  }

  return {
    id: "stripe",
    name: "Stripe",
    async *read(call, start) {
      const monthsBack = o.months ?? 24;
      let resume = start.resume;
      const since = resume?.since ?? start.newest ?? Math.floor(now() / 1000) - monthsBack * 31 * 86_400;
      let activeSubscriptions = start.activeSubscriptions;
      for (;;) {
        const query: [string, string][] = [["limit", "100"], ["created[gte]", String(since)]];
        if (resume) query.push(["starting_after", resume.after]);
        const page = await get(call, "balance_transactions", query);
        const rows = page.data as Txn[];
        const newest: number = resume?.newest ?? rows[0]?.created ?? since;
        const more = page.has_more && rows.length > 0;
        resume = more ? { after: rows[rows.length - 1]!.id, since, newest } : null;
        if (!more) activeSubscriptions = await countSubscriptions(call);
        yield {
          records: rows.flatMap((t) => toRecord(t) ?? []),
          state: { newest: more ? start.newest : newest, resume, lastSync: more ? start.lastSync : new Date(now()).toISOString(), activeSubscriptions },
        };
        if (!more) return;
      }
    },
  };

  /** Optional permission: without it the rest still works and the count is simply not shown. */
  async function countSubscriptions(call: StripeGet): Promise<number | null> {
    let total = 0, after: string | null = null;
    try {
      for (;;) {
        const q: [string, string][] = [["limit", "100"], ["status", "active"]];
        if (after) q.push(["starting_after", after]);
        const p = await get(call, "subscriptions", q);
        total += p.data.length;
        if (!p.has_more || !p.data.length) return total;
        after = (p.data[p.data.length - 1] as { id: string }).id;
      }
    } catch { return null; }
  }
}

export const razorpayProvider: PaymentProvider<{ text: string; unit: "rupees" | "paise" }> = {
  id: "razorpay",
  name: "Razorpay",
  async *read(input, state) {
    yield { records: razorpayCsv(input.text, input.unit).rows, state: { ...state, lastSync: new Date().toISOString() } };
  },
};
