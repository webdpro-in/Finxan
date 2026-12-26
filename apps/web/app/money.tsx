"use client";
import { D, currencyName, currencySize, formatMoney, isCurrency, type Currency } from "@finxan/engine";
import { CurrencyOptions, Icon, cx } from "@finxan/ui";
import { useSyncExternalStore } from "react";

const KEY = "currency", heard = new Set<() => void>();
let now: Currency | null = null;
const read = (): Currency => { if (!now) { const c = localStorage.getItem(KEY); now = isCurrency(c) ? c : "USD"; } return now; };
/** Dollars until the visitor chooses. The choice stays in their browser. */
export const useCurrency = (): Currency => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, read, () => "USD");
const choose = (c: Currency) => { now = c; localStorage.setItem(KEY, c); heard.forEach((f) => f()); };

/** The site's invented amounts are written once and shown at a size that suits each currency. This is not an exchange rate. */
export const sized = (v: string, c: Currency): string => (c === "INR" ? v : new D(v).div(20).times(currencySize(c)).toFixed());
export const show = (v: string, c: Currency): string => formatMoney(new D(sized(v, c)), c);
export const Amount = ({ v }: { v: string }) => <>{show(v, useCurrency())}</>;

/** Shows the three-letter code. The full names are in the list. */
export function CurrencyPick({ label, className }: { label?: string; className?: string }) {
  // Browsers name a few currencies differently from the machine that builds the site, so the list is filled in by the browser.
  const c = useCurrency(), here = useSyncExternalStore(() => () => {}, () => true, () => false);
  return <label className={cx("inline-flex items-center gap-2.5 text-sm", className)}>{label && <span className="text-soft">{label}</span>}<span className="relative inline-flex h-10 items-center gap-1 rounded-[10px] border border-edge bg-surface px-3 font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-act">{c}<Icon name="chevron" size={14} /><select aria-label="Currency" title={currencyName(c)} className="absolute inset-0 w-full cursor-pointer opacity-0" value={c} onChange={(e) => choose(e.currentTarget.value as Currency)}>{here ? <CurrencyOptions /> : <option value={c}>{c}</option>}</select></span></label>;
}
