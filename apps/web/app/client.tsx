"use client";
import { D, breakEvenUnits, formatMoney, formatMonth, formatValue, founderModel, investorModel, irr, moic, ownerModel, sampleFounder, sampleFounderPlan, sampleHoldings, sampleIn, sampleInvestorPlan, sampleOwner, sampleOwnerPlan, type Calc, type Currency } from "@finxan/engine";
import { CashChart, Choice, cx, Donut, FlowChart, FormulaProvider, Icon, MoneyField, Num, Slider, ValueBars, ownershipSlices } from "@finxan/ui";
import { LANGUAGES, instant, type Lang } from "@finxan/connect";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Live } from "./live";
import { CurrencyPick, show, sized, useCurrency } from "./money";
import { BASE, RELEASE } from "./site";

/** Fixed so the page is the same when built and when opened. */
const AS_OF = "2026-01-01";
/** Sliders keep the original invented amounts and show them in the chosen currency. */
const none = (c: Currency, word: string) => (v: string) => (+v ? show(v, c) : word);

/** Fades a section in once, and only if it starts below the screen. Without scripts it is simply visible. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || el.getBoundingClientRect().top < innerHeight) return;
    el.dataset.wait = "";
    const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { el.dataset.shown = ""; delete el.dataset.wait; o.disconnect(); } }, { rootMargin: "0px 0px -8% 0px" });
    o.observe(el); return () => o.disconnect();
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}

/** The product itself: one slider, and runway and ownership both move. */
export function HeroPanel() {
  const c = useCurrency(), [raise, setRaise] = useState("20000000");
  const data = useMemo(() => sampleIn({ ...sampleFounder(AS_OF), hires: [] }, c), [c]);
  const r = useMemo(() => founderModel(data, sampleIn({ ...sampleFounderPlan, growthPct: "0", raise, poolPct: "0", closeMonth: "4" }, c), c), [data, raise, c]);
  const pct = r.ownershipAfter.value.kind === "percent" ? +r.ownershipAfter.value.value : 0, months = r.plan.months.slice(0, 18), top = +sized("66000000", c);
  return (
    <FormulaProvider><div className="card !rounded-[24px] p-5 sm:p-7">
      <div className="grid grid-cols-2 gap-5"><div><p className="text-sm text-soft">Your cash lasts</p><Num calc={r.plan.runway} className="display text-[1.75rem] leading-9 font-bold sm:text-4xl" /><p className="mt-1 text-[13px] text-soft">Today: {formatValue(r.today.runway.value)}</p></div>
        <div><p className="text-sm text-soft">You would own</p><Num calc={r.ownershipAfter} className="display text-[1.75rem] leading-9 font-bold sm:text-4xl" /><p className="mt-1 text-[13px] text-soft">Today: {formatValue(r.ownershipNow.value)}</p></div></div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-track" aria-hidden><div className="grow h-full rounded-full bg-cgreen" style={{ width: `${pct}%` }} /></div>
      <div className="mt-6" role="img" aria-label={`Cash at the end of each month. It ends month 18 at ${months[17] ? formatMoney(new D(months[17].closing), c) : "zero"}.`}><p className="mb-2 flex flex-wrap gap-x-5 text-[13px] text-soft"><span><i className="mr-1.5 inline-block size-2.5 rounded-xs bg-cblue" />Cash each month</span>{+raise > 0 && <span><i className="mr-1.5 inline-block size-2.5 rounded-xs bg-corange" />Money arrives</span>}</p>
        <div className="flex h-36 items-end gap-1 sm:h-44 sm:gap-1.5">{months.map((m, i) => <span key={m.month} className="flex h-full flex-1 items-end rounded-sm bg-sunken"><span className="hero-bar w-full rounded-sm" style={{ height: `${Math.max(1.5, Math.min(100, (+m.closing / top) * 100))}%`, animationDelay: `${i * 18}ms`, background: m.month === 4 && +raise ? "var(--c-orange)" : "var(--c-blue)" }} /></span>)}</div></div>
      <div className="mt-6 border-t border-line pt-4"><Slider label={`Raise, at ${show("80000000", c)} before the money`} value={raise} onChange={setRaise} min={0} max={60_000_000} step={1_000_000} format={none(c, "No round")} /><p className="mt-1.5 text-[13px] text-soft">Sample numbers. Drag the slider, or select a result to see its formula.</p></div></div></FormulaProvider>
  );
}

/** One decision, two paths. Both columns come from the same engine as the app. */
export function Story() {
  const c = useCurrency(), data = useMemo(() => sampleIn({ ...sampleFounder(AS_OF), hires: [] }, c), [c]);
  const run = (raise: string) => founderModel(data, sampleIn({ ...sampleFounderPlan, growthPct: "0", raise, poolPct: "0", closeMonth: "4", exitValue: "500000000" }, c), c), stay = run("0"), take = run("20000000");
  const date = (c: Calc) => (c.value.kind === "date" ? formatMonth(c.value.value) : formatValue(c.value));
  const rows: [string, Calc, Calc, ((c: Calc) => string)?][] = [["Your cash lasts", stay.plan.runway, take.plan.runway], ["Cash runs out", stay.plan.cashOut, take.plan.cashOut, date], ["You would own", stay.ownershipAfter, take.ownershipAfter], [`Your share of a ${show("500000000", c)} sale`, stay.exitAfter, take.exitAfter]];
  const Side = ({ title, note, at, tone }: { title: string; note: string; at: 1 | 2; tone: string }) => <div className={cx("card !rounded-[24px] overflow-hidden", tone)}><div className="p-6 pb-0 sm:p-8 sm:pb-0"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-1 text-soft">{note}</p></div><dl className="px-6 pb-3 sm:px-8 sm:pb-4">{rows.map((row) => <div key={row[0]} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-4 last:border-0"><dt className="text-soft">{row[0]}</dt><dd className="text-2xl font-semibold"><Num calc={row[at]} /></dd></div>)}</dl></div>;
  return <FormulaProvider><div className="grid gap-4 lg:grid-cols-2"><Side title="Stay bootstrapped" note="Keep everything, and live on what you have." at={1} tone="border-t-4 !border-t-cblue" /><Side title={`Raise ${show("20000000", c)}`} note={`At ${show("80000000", c)} before the money, arriving in month 4.`} at={2} tone="border-t-4 !border-t-corange" /></div><p className="mt-4 text-sm text-soft">A made-up startup with steady revenue and costs. Sale amounts ignore investor preferences, debt, fees and tax, so you could receive less.</p></FormulaProvider>;
}

const raised = () => ({ data: { ...sampleFounder(AS_OF), hires: [] }, plan: { ...sampleFounderPlan, growthPct: "0", poolPct: "0", closeMonth: "4" } });
/** The same answer in every language, with a recording made by the voice inside the app. */
export function Languages() {
  const [lang, setLang] = useState<Lang>("h"), [on, setOn] = useState(false), audio = useRef<HTMLAudioElement>(null);
  const l = LANGUAGES.find((x) => x.code === lang)!, text = useMemo(() => instant({ role: "founder", currency: "USD", ...sampleIn(raised(), "USD") }, "runway", lang).text, [lang]);
  const pick = (c: Lang) => { audio.current?.pause(); setOn(false); setLang(c); };
  const play = () => { const a = audio.current!; if (on) a.pause(); else { a.currentTime = 0; a.play().catch(() => setOn(false)); } };
  return <div className="panel t-blue flex h-full flex-col p-6 sm:p-8"><h3 className="text-xl font-semibold">It speaks your language</h3><p className="mt-1 text-soft">Ask out loud, and hear the answer. Choose one to try it.</p>
    <div role="group" aria-label="Language" className="mt-5 flex flex-wrap gap-2">{LANGUAGES.map((x) => <button key={x.code} type="button" lang={x.tag} aria-pressed={x.code === lang} onClick={() => pick(x.code)} className={cx("min-h-10 rounded-[10px] bg-surface px-4 text-sm font-medium", x.code === lang ? "text-act ring-2 ring-act" : "text-soft hover:text-ink")}>{x.own}</button>)}</div>
    <div className="card mt-auto !rounded-[20px] p-5 [.panel>&]:mt-6"><p lang={l.tag} className="min-h-24 text-lg leading-relaxed" aria-live="polite">{text}</p><button type="button" onClick={play} className="cta cta-main mt-4 !h-11 !px-5"><Icon name={on ? "stop" : "sound"} />{on ? "Stop" : "Hear it"}</button><audio ref={audio} src={`${BASE}/voice/${lang}.mp3`} preload="none" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setOn(false)} /></div></div>;
}

const FOR: [string, string, string][] = [["For founders", "See how long cash lasts, what a round costs you and what a hire changes.", "founder"], ["For business owners", "See your profit, when bills land and whether you can afford the next purchase.", "owner"], ["For investors", "See what each company is worth, how old that number is and what an exit could pay.", "investor"]];
/** A wide photo with one short list to open. */
export function ForWho() {
  const [open, setOpen] = useState(0);
  return <div className="panel relative grid min-h-[420px] items-end lg:items-center"><img src={`${BASE}/photos/field.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /><ul className="relative m-3 rounded-[20px] bg-surface p-2 sm:m-6 lg:ml-auto lg:w-[430px]">{FOR.map(([t, d], i) => <li key={t} className="border-b border-line last:border-0"><button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left text-xl font-semibold">{t}<span className="grid size-8 shrink-0 place-items-center rounded-full bg-act-wash text-act"><Icon name="plus" size={16} className={cx("transition-transform", open === i && "rotate-45")} /></span></button>{open === i && <p className="px-4 pb-5 text-soft">{d}</p>}</li>)}</ul></div>;
}

/** Three small, real results on pastel cards. */
export function Minis() {
  const c = useCurrency(), r = useMemo(() => { const x = sampleIn(raised(), c); return founderModel(x.data, x.plan, c); }, [c]), b = useMemo(() => ownerModel(sampleIn(sampleOwner(AS_OF), c), sampleIn(sampleOwnerPlan, c), c), [c]);
  const months = r.plan.months.slice(0, 12), top = Math.max(...months.map((m) => +m.closing)), own = r.ownershipAfter.value.kind === "percent" ? +r.ownershipAfter.value.value : 0;
  const Card = ({ tone, title, note, children }: { tone: string; title: string; note: string; children: ReactNode }) => <article className={cx("panel flex flex-col p-4", tone)}><div className="card flex min-h-60 flex-col justify-between !rounded-[18px] p-5">{children}</div><h3 className="mt-5 px-2 text-lg font-semibold">{title}</h3><p className="mt-1 px-2 pb-3 text-soft">{note}</p></article>;
  return <FormulaProvider><div className="grid gap-4 md:grid-cols-3">
    <Card tone="t-orange" title="Cash and runway" note="Know the month your money runs out, before it does."><div><p className="text-sm text-soft">Your cash lasts</p><Num calc={r.plan.runway} className="display text-3xl font-bold" /></div><div aria-hidden className="flex h-24 items-end gap-1">{months.map((m) => <span key={m.month} className="flex-1 rounded-sm" style={{ height: `${Math.max(4, (+m.closing / top) * 100)}%`, background: m.month === 4 ? "var(--c-orange)" : "var(--c-blue)" }} />)}</div></Card>
    <Card tone="t-blue" title="Ownership" note="See your share before and after any round."><div><p className="text-sm text-soft">You would own</p><Num calc={r.ownershipAfter} className="display text-3xl font-bold" /></div><div aria-hidden className="flex items-center gap-5"><svg viewBox="0 0 42 42" className="size-24 -rotate-90"><circle cx="21" cy="21" r="16" fill="none" stroke="var(--track)" strokeWidth="7" /><circle cx="21" cy="21" r="16" fill="none" stroke="var(--c-blue)" strokeWidth="7" pathLength={100} strokeDasharray={`${own} 100`} /></svg><p className="text-sm text-soft">Today it&rsquo;s {formatValue(r.ownershipNow.value)}</p></div></Card>
    <Card tone="t-green" title="Profit and bills" note="Test a price, a loan or a purchase in seconds."><div><p className="text-sm text-soft">Profit a month</p><Num calc={b.plan.profit} className="display text-3xl font-bold" /></div><dl className="divide-y divide-line text-sm">{[["Cash today", b.cash], ["Lowest cash ahead", b.plan.lowest]].map(([n, c]) => <div key={n as string} className="flex justify-between gap-3 py-2.5"><dt className="text-soft">{n as string}</dt><dd className="font-semibold"><Num calc={c as Calc} /></dd></div>)}</dl></Card></div></FormulaProvider>;
}

type Who = "founder" | "owner" | "investor" | "personal";
const ASKS: Record<Who, [string, string]> = { founder: ["How long do we last, and what will I own?", "Test hires, growth and funding rounds."], owner: ["Am I making money, and can I pay my bills?", "Try a purchase, a loan, a new hire or a price change."], investor: ["What do I own, and what could it return?", "Track each company, spot old valuations and model an exit."], personal: ["Where does my money go, and what can I afford?", "Spending, goals, loans and savings."] };
const Stat = ({ label, calc, before }: { label: string; calc: Calc; before?: Calc }) => <div className="min-w-0"><p className="text-sm text-soft">{label}</p><Num calc={calc} className="display text-[1.75rem] leading-9 font-bold" />{before && formatValue(before.value) !== formatValue(calc.value) && <p className="text-[13px] text-soft">Today: {formatValue(before.value)}</p>}</div>;
const Board = ({ says, stats, sliders, chart }: { says: string; stats: ReactNode; sliders: ReactNode; chart: ReactNode }) => (
  <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"><div className="card min-w-0 p-5 sm:p-7"><p className="display min-h-[2.3em] max-w-[30ch] text-2xl leading-[1.15] font-bold" aria-live="polite">{says}</p><div className="mt-5 grid gap-5 sm:grid-cols-3">{stats}</div><div className="mt-7">{chart}</div></div><div className="card p-5 sm:p-6"><h3 className="mb-5 font-semibold">Try a change</h3><div className="space-y-5">{sliders}</div></div></div>
);

function FounderDemo({ own }: { own?: boolean }) {
  const c = useCurrency(), [plan, setPlan] = useState(sampleFounderPlan), [data, setData] = useState(() => sampleIn(sampleFounder(AS_OF), c)), used = useMemo(() => sampleIn(plan, c), [plan, c]), set = (k: keyof typeof plan) => (v: string) => setPlan({ ...plan, [k]: v });
  const r = useMemo(() => founderModel(data, used, c), [data, used, c]), run = r.plan.runway.value, span = run.kind === "months" ? Math.min(48, Math.max(18, Math.ceil(+run.value / 6) * 6)) : 24;
  const board = <Board says={run.kind === "months" ? `Cash lasts ${formatValue(run)}, and you keep ${formatValue(r.ownershipAfter.value)}.` : "With this plan, cash doesn’t run out."} stats={<><Stat label="Runway" calc={r.plan.runway} before={r.today.runway} /><Stat label="Net burn a month" calc={r.plan.netBurn} before={r.today.netBurn} /><Stat label="You keep" calc={r.ownershipAfter} before={r.ownershipNow} /></>}
    sliders={<><Slider label="Raise amount" value={plan.raise} onChange={set("raise")} min={0} max={60_000_000} step={1_000_000} format={none(c, "No round")} /><Slider label="Pre-money valuation" value={plan.preMoney} onChange={set("preMoney")} min={10_000_000} max={300_000_000} step={5_000_000} format={(v) => show(v, c)} /><Slider label="Revenue growth" value={plan.growthPct} onChange={set("growthPct")} min={-5} max={15} step={0.5} format={(v) => `${v}% a month`} /><Slider label="Extra hires now" value={plan.extraHires} onChange={set("extraHires")} min={0} max={10} step={1} format={(v) => (+v ? v : "None")} hint={`At ${show(plan.hireCost, c)} a month each`} /><Slider label="ESOP pool" value={plan.poolPct} onChange={set("poolPct")} min={0} max={25} step={1} format={(v) => `${v}%`} /></>}
    chart={<CashChart plan={r.plan.months.slice(0, span)} base={r.today.months.slice(0, span)} events={r.events} currency={c} asOf={AS_OF} height={280} />} />;
  const live = <Live w={{ role: "founder", currency: c, data, plan: used }} />;
  if (!own) return <>{board}{live}</>;
  return <div className="space-y-4">{board}<div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2"><div className="card p-5 sm:p-7"><h3 className="mb-5 font-semibold">Who owns the company</h3><Donut parts={ownershipSlices(data, r).map((s) => ({ id: s.id, name: s.name, calc: s.after, color: s.color }))} center={<><span className="display text-2xl font-bold">{formatValue(r.ownershipAfter.value)}</span><span className="text-[13px] text-soft">is yours</span></>} /></div>
    <div className="card p-5 sm:p-7"><h3 className="font-semibold">Use your own numbers</h3><p className="mt-1 mb-4 text-sm text-soft">They stay in this browser tab. Nothing is sent anywhere.</p><div className="space-y-4"><MoneyField label="Cash" value={data.cash} onChange={(cash) => setData({ ...data, cash })} /><MoneyField label="Monthly revenue" value={data.revenue} onChange={(revenue) => setData({ ...data, revenue })} /><MoneyField label="Monthly expenses" value={data.expenses} onChange={(expenses) => setData({ ...data, expenses })} /></div></div></div>{live}</div>;
}
function OwnerDemo() {
  const c = useCurrency(), [plan, setPlan] = useState(sampleOwnerPlan), used = useMemo(() => sampleIn(plan, c), [plan, c]), data = useMemo(() => sampleIn(sampleOwner(AS_OF), c), [c]), set = (k: keyof typeof plan) => (v: string) => setPlan({ ...plan, [k]: v }), r = useMemo(() => ownerModel(data, used, c), [data, used, c]);
  return <><Board says={`Your lowest cash over the next 12 months would be ${formatValue(r.plan.lowest.value)}.`} stats={<><Stat label="Lowest cash ahead" calc={r.plan.lowest} before={r.today.lowest} /><Stat label="Net profit a month" calc={r.plan.profit} before={r.today.profit} /><Stat label="Room above safety level" calc={r.cushion} /></>}
    sliders={<><Slider label="Buy something for" value={plan.purchase} onChange={set("purchase")} min={0} max={3_000_000} step={100_000} format={none(c, "Nothing")} /><Slider label="Borrow" value={plan.newLoan} onChange={set("newLoan")} min={0} max={3_000_000} step={100_000} format={none(c, "Nothing")} hint={+plan.newLoan ? `At ${plan.loanRatePct}% a year for ${plan.loanMonths} months` : undefined} /><Slider label="Price" value={plan.pricePct} onChange={set("pricePct")} min={-20} max={20} step={1} format={(v) => `${+v > 0 ? "+" : ""}${v}%`} /><Slider label="Number of sales" value={plan.volumePct} onChange={set("volumePct")} min={-50} max={50} step={1} format={(v) => `${+v > 0 ? "+" : ""}${v}%`} /></>}
    chart={<FlowChart months={r.plan.months} currency={c} height={280} />} /><Live w={{ role: "owner", currency: c, data, plan: used }} /></>;
}
function InvestorDemo() {
  const c = useCurrency(), [plan, setPlan] = useState(sampleInvestorPlan), data = useMemo(() => ({ asOf: AS_OF, holdings: sampleIn(sampleHoldings(AS_OF), c) }), [c]), set = (k: keyof typeof plan) => (v: string) => setPlan({ ...plan, [k]: v }), r = useMemo(() => investorModel(data.holdings, plan, AS_OF, c), [data, plan, c]);
  return <><Board says={`${formatValue(r.invested.value)} invested would become ${formatValue(r.exit.proceeds.value)}.`} stats={<><Stat label="Total value at exit" calc={r.exit.proceeds} /><Stat label="Times your money" calc={r.exit.moic} /><Stat label="Yearly return (IRR)" calc={r.exit.irr} /></>}
    sliders={<><Slider label="Exit value" value={plan.exitMultiple} onChange={set("exitMultiple")} min={0} max={10} step={0.25} format={(v) => `${v}x latest valuation`} /><Slider label="Exit in" value={plan.exitYears} onChange={set("exitYears")} min={0.5} max={12} step={0.5} format={(v) => `${v} years`} /><Slider label="Future dilution" value={plan.dilutionPct} onChange={set("dilutionPct")} min={0} max={80} step={1} format={(v) => `${v}%`} hint="How much later rounds shrink your stake" /></>}
    chart={<ValueBars rows={r.holdings.map((h) => ({ id: h.holding.id, name: h.holding.company, invested: h.invested, value: h.value, realised: h.holding.status === "realised" }))} />} /><Live w={{ role: "investor", currency: c, data, plan }} /></>;
}
export function Demo({ full }: { full?: boolean }) {
  const c = useCurrency(), [who, setWho] = useState<Who>("founder");
  return <FormulaProvider><div className="mb-6"><div className="flex flex-wrap items-center justify-between gap-4"><Choice label="Show the demo for" hideLabel value={who} onChange={setWho} options={[["founder", "Founder"], ["owner", "Business"], ["investor", "Investor"], ["personal", "Personal"]]} />{who !== "personal" && <CurrencyPick label="Show amounts in" />}</div><p className="mt-5 text-xl font-semibold">{ASKS[who][0]}</p><p className="mt-1 text-soft">{ASKS[who][1]}{who !== "personal" && " Sample numbers. Select any result to see its formula."}</p></div>{who === "founder" ? <FounderDemo key={c} own={full} /> : who === "owner" ? <OwnerDemo /> : who === "investor" ? <InvestorDemo /> : <div className="card p-7"><p className="font-semibold">Coming soon</p><p className="mt-1 max-w-[56ch] text-soft">Personal finance isn&rsquo;t built yet. Founder, business owner and investor work today.</p></div>}</FormulaProvider>;
}

/** Real engine results for the home page, each with its own formula. */
export function Proof() {
  const c = useCurrency(), m = (amount: string) => ({ amount: sized(amount, c), currency: c, source: "assumed" as const });
  const list = [breakEvenUnits(m("390000"), m("450"), m("210"), c), moic(new D(sized("1000000", c)), new D(sized("3000000", c)), c), irr([{ date: "2020-01-01", amount: `-${sized("1000000", c)}` }, { date: "2025-01-01", amount: sized("3000000", c) }], c)];
  return <FormulaProvider><dl className="divide-y divide-line">{list.map((x) => <div key={x.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-4 first:pt-0 last:pb-0"><dt className="font-medium">{x.label}</dt><dd className="text-xl font-semibold"><Num calc={x} /></dd><dd className="num col-span-2 mt-1 text-sm text-soft">{x.working}</dd></div>)}</dl></FormulaProvider>;
}

type OS = "mac" | "windows" | "linux";
const NAMES: Record<OS, [string, string]> = { mac: ["Mac", "macOS 13.4 or later, Apple silicon (M1 or newer)"], windows: ["Windows", "Windows 10 or later"], linux: ["Linux", "AppImage, .deb or .rpm"] };
const STEPS: Record<OS, [string, string][]> = {
  mac: [["Open the download", "Double-click the finxan file in your Downloads folder."], ["Drag it to Applications", "Drop the finxan icon on the Applications folder."], ["Open finxan", "Your Mac asks once if you want to open it. Choose Open."]],
  windows: [["Open the download", "Double-click the finxan installer in your Downloads folder."], ["Follow the installer", "Choose Next, then Install."], ["Open finxan", "Find it in the Start menu."]],
  linux: [["Pick your package", "Use .deb for Ubuntu and Debian, .rpm for Fedora, or the AppImage anywhere."], ["Install it", "Open the package, or make the AppImage executable."], ["Open finxan", "Find it in your apps."]],
};
const detect = (): OS | null => { const u = navigator.userAgent; return /iPhone|iPad|Android/i.test(u) ? null : /Mac/i.test(u) ? "mac" : /Win/i.test(u) ? "windows" : /Linux|X11/i.test(u) ? "linux" : null; };
export function Downloads() {
  const os = useSyncExternalStore(() => () => {}, detect, () => null), [pick, setPick] = useState<OS | null>(null), at = pick ?? os ?? "mac", url = RELEASE.downloads[at];
  return <div><div className="panel t-orange p-7 sm:p-10"><h1 className="headline text-4xl sm:text-6xl">Download finxan for {NAMES[at][0]}</h1><p className="mt-4 text-soft">{NAMES[at][1]}. Free during beta, with no account.</p>
      {url ? <a href={url} className="cta cta-main mt-8">Download {RELEASE.version}<Icon name="next" /></a> : <div className="mt-8 max-w-[56ch] rounded-lg bg-surface p-5"><p className="font-semibold">Coming soon</p><p className="mt-1 text-soft">The installer isn&rsquo;t published yet. The demo runs the same calculations in your browser today.</p><Link href="/demo/" className="cta cta-main mt-4">Try the demo<Icon name="next" /></Link></div>}
      <div className="mt-7"><Choice label="Other systems" value={at} onChange={setPick} options={(Object.keys(NAMES) as OS[]).map((o) => [o, NAMES[o][0]])} /></div>{os === null && <p className="mt-4 text-sm text-soft">finxan runs on computers. On a phone, use the demo.</p>}</div>
    <h2 className="headline mt-16 text-3xl">How to install it</h2><ol className="mt-6 grid gap-4 md:grid-cols-3">{STEPS[at].map(([t, d], i) => <li key={t} className="card p-6"><span className="display text-3xl font-bold text-act">{i + 1}</span><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-soft">{d}</p></li>)}</ol></div>;
}
