"use client";
import { D, breakEvenUnits, formatMoney, founderModel, irr, moic, sampleFounder, sampleFounderPlan, type FounderScenario } from "@finxan/engine";
import { CashChart, Compare, Figure, FormulaProvider, FounderOwnership, FounderSliders, Icon, MoneyField, Num, Section, Slider, Strip, founderHeadline } from "@finxan/ui";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { RELEASE } from "./site";

/** Fixed so the page is the same when built and when opened. */
const AS_OF = "2026-01-01";
const inr = (v: string) => formatMoney(new D(v), "INR");

export function ThemeButton() {
  const flip = () => { const r = document.documentElement, t = r.dataset.theme === "dark" ? "light" : "dark"; r.dataset.theme = t; localStorage.setItem("theme", t); };
  return <button type="button" onClick={flip} aria-label="Switch between light and dark" className="group rounded-md p-2 text-soft hover:bg-sunken hover:text-ink"><Icon name="moon" className="in-data-[theme=dark]:hidden" /><Icon name="sun" className="hidden in-data-[theme=dark]:block" /></button>;
}

/** The product itself, small: one slider, two consequences. */
export function HeroDemo() {
  const [raise, setRaise] = useState("20000000");
  const data = useMemo(() => ({ ...sampleFounder(AS_OF), hires: [] }), []);
  const r = useMemo(() => founderModel(data, { ...sampleFounderPlan, growthPct: "0", raise, poolPct: "5", closeMonth: "4" }, "INR"), [data, raise]);
  return (
    <FormulaProvider><div className="rounded-lg border border-line bg-surface p-5 shadow-2xl"><div className="flex items-baseline justify-between"><p className="font-semibold">What if we raise money?</p><p className="text-[13px] text-warn">Sample data</p></div>
      <div className="mt-4"><Slider label="Raise at ₹8 cr pre-money" value={raise} onChange={setRaise} min={0} max={60_000_000} step={1_000_000} format={(v) => (+v ? inr(v) : "No round")} /></div>
      <div className="mt-3 grid grid-cols-2 gap-4 border-y border-line py-4"><div><p className="text-[13px] text-soft">Cash lasts</p><Num calc={r.plan.runway} className="text-2xl font-semibold tracking-tight" /></div><div><p className="text-[13px] text-soft">You keep</p><Num calc={r.ownershipAfter} className="text-2xl font-semibold tracking-tight" /></div></div>
      <div className="mt-4"><CashChart plan={r.plan.months.slice(0, 36)} base={r.today.months.slice(0, 36)} events={r.events} currency="INR" asOf={AS_OF} height={190} /></div></div></FormulaProvider>
  );
}

export function Demo() {
  const [plan, setPlan] = useState<FounderScenario>(sampleFounderPlan);
  const [data, setData] = useState(() => sampleFounder(AS_OF));
  const r = useMemo(() => founderModel(data, plan, "INR"), [data, plan]);
  const span = r.plan.runway.value.kind === "months" ? Math.min(48, Math.max(18, Math.ceil(Number(r.plan.runway.value.value) / 6) * 6)) : 24;
  const rows = ["Runway", "Cash-out date", "My ownership"];
  const col = (id: string, name: string, p: FounderScenario) => { const x = founderModel(data, p, "INR"); return { id, name, results: [x.plan.runway, x.plan.cashOut, x.ownershipAfter] }; };
  return (
    <FormulaProvider><div className="space-y-5">
      <p className="max-w-[34ch] text-[1.7rem] leading-[1.2] font-semibold tracking-tight" aria-live="polite">{founderHeadline(r)}</p>
      <Strip><Figure calc={r.plan.runway} before={r.today.runway} label="Runway" big /><Figure calc={r.plan.cashOut} before={r.today.cashOut} /><Figure calc={r.plan.netBurn} before={r.today.netBurn} label="Net burn a month" /><Figure calc={r.ownershipAfter} before={r.ownershipNow} label="My ownership after round" /></Strip>
      <div className="grid gap-5 lg:grid-cols-[1fr_330px]"><Section title="Cash forecast"><CashChart plan={r.plan.months.slice(0, span)} base={r.today.months.slice(0, span)} events={r.events} currency="INR" asOf={AS_OF} height={360} /></Section><Section title="What if?"><FounderSliders plan={plan} onChange={setPlan} currency="INR" /></Section></div>
      <div className="grid gap-5 lg:grid-cols-[1fr_330px]"><Section title="Who owns what"><FounderOwnership data={data} result={r} /></Section><Section title="Your numbers" note="These stay in this browser tab. Nothing is sent anywhere."><div className="space-y-4"><MoneyField label="Cash" value={data.cash} onChange={(cash) => setData({ ...data, cash })} /><MoneyField label="Monthly revenue" value={data.revenue} onChange={(revenue) => setData({ ...data, revenue })} /><MoneyField label="Monthly expenses" value={data.expenses} onChange={(expenses) => setData({ ...data, expenses })} /></div></Section></div>
      <Section title="Three ways to go"><Compare rows={rows} columns={[col("now", "Your sliders", plan), col("no", "No round", { ...plan, raise: "0", poolPct: "5" }), col("big", "Raise ₹4 cr", { ...plan, raise: "40000000" })]} /></Section>
    </div></FormulaProvider>
  );
}

/** Real engine results for the home page, each with its own formula. */
export function Proof() {
  const m = (amount: string) => ({ amount, currency: "INR" as const, source: "assumed" as const });
  const list = [breakEvenUnits(m("390000"), m("450"), m("210"), "INR"), moic(new D("1000000"), new D("3000000"), "INR"), irr([{ date: "2020-01-01", amount: "-1000000" }, { date: "2025-01-01", amount: "3000000" }], "INR")];
  return <FormulaProvider><dl className="divide-y divide-line border-y border-line">{list.map((c) => <div key={c.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-4"><dt className="font-medium">{c.label}</dt><dd className="text-xl font-semibold"><Num calc={c} /></dd><dd className="num col-span-2 mt-1 text-sm text-soft">{c.working}</dd></div>)}</dl></FormulaProvider>;
}

type OS = "mac" | "windows" | "linux";
const NAMES: Record<OS, [string, string]> = { mac: ["macOS", "Apple silicon and Intel"], windows: ["Windows", "Windows 10 or later"], linux: ["Linux", "AppImage, .deb or .rpm"] };
const detect = (): OS | null => { const u = navigator.userAgent; return /iPhone|iPad|Android/i.test(u) ? null : /Mac/i.test(u) ? "mac" : /Win/i.test(u) ? "windows" : /Linux|X11/i.test(u) ? "linux" : null; };
export function Downloads() {
  const os = useSyncExternalStore(() => () => {}, detect, () => null);
  const any = Object.values(RELEASE.downloads).some(Boolean);
  const order = (Object.keys(NAMES) as OS[]).sort((a, b) => Number(b === os) - Number(a === os));
  return <div>{!any && <p className="mb-6 rounded-md bg-warn-wash px-4 py-3">Installers aren&rsquo;t published yet. You can use the <Link className="link" href="/demo/">demo</Link> now, with the same calculations.</p>}
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">{order.map((o) => { const url = RELEASE.downloads[o]; return <li key={o} className="flex flex-wrap items-center gap-4 px-5 py-5"><div className="flex-1"><p className="text-lg font-semibold">{NAMES[o][0]}{o === os && <span className="ml-3 text-sm font-medium text-act">Your computer</span>}</p><p className="text-sm text-soft">{NAMES[o][1]}</p></div>{url ? <a href={url} className={`cta ${o === os ? "cta-main" : "cta-quiet"}`}>Download {RELEASE.version}</a> : <span className="text-sm text-soft">Coming soon</span>}</li>; })}</ul></div>;
}
