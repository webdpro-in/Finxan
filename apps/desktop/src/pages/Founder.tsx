import { type Currency, D, addMonths, decideFounder, exitProceeds, founderChecks, formatMonth, formatValue, founderModel, hireImpact, hiringRead, ownershipRead, type FounderGoal, type FounderScenario, type Hire, type Holder, type MoneyInput } from "@finxan/engine";
import { Button, CashChart, Choice, Compare, Dialog, Donut, Empty, FounderOwnership, FounderSliders, MiniBars, MoneyCell, RowBars, MoneyField, Notice, Num, Section, Slider, TextField, Tile, founderHeadline, ownershipSlices, rangeFor, Grid } from "@finxan/ui";
import { formatMoney } from "@finxan/engine";
import { useMemo, useState } from "react";
import { fundingPlan, newId, useApp, useWS, type Saved } from "../model";
import { DEFAULT_GOAL } from "@finxan/connect";
import { Checks, Fit, Lead, Meaning, NextSteps, Questions, type Ask, RemoveButton, SinceLast } from "../parts";

type Go = { go: (p: string) => void };
const useFounder = () => { const w = useWS("founder"); const r = useMemo(() => founderModel(w.ws.data, w.ws.plan, w.ws.currency), [w.ws.data, w.ws.plan, w.ws.currency]); return { ...w, r }; };

export function Overview({ go }: Go) {
  const { ws, set, setPlan, r } = useFounder();
  const { say } = useApp();
  const [edit, setEdit] = useState(false), [when, setWhen] = useState<"now" | "after">("after");
  const blank = !ws.data.cash.amount || !ws.data.expenses.amount || !ws.data.revenue.amount;
  if (blank) return <><Empty title="Add three numbers to see your runway" action={<Button kind="main" onClick={() => setEdit(true)}>Add my numbers</Button>}>finxan needs your cash, monthly revenue and monthly expenses. It won&rsquo;t guess any of them.</Empty>{edit && <Numbers onClose={() => setEdit(false)} />}</>;
  const span = r.plan.runway.value.kind === "months" ? Math.min(48, Math.max(18, Math.ceil(Number(r.plan.runway.value.value) / 6) * 6)) : 24;
  const save = () => { const before = ws.scenarios; set({ scenarios: [...before, { id: newId(), name: `Scenario ${before.length + 1}`, plan: ws.plan }] }); say({ text: "Scenario saved.", undo: () => set({ scenarios: before }) }); };
  const slices = ownershipSlices(ws.data, r), side = r.round ? when : "now", me = side === "now" ? r.ownershipNow : r.ownershipAfter;
  const bars = (k: "moneyOut" | "closing") => r.plan.months.slice(0, 12).map((m) => ({ name: formatMonth(m.end), size: Math.max(0, Number(m[k])), text: formatMoney(new D(m[k]), ws.currency) }));
  return (
    <>
      <Lead note={r.plan.turnsPositive ? `Revenue covers expenses from month ${r.plan.turnsPositive}. Select any number to see how it was worked out.` : "Select any number to see how it was worked out."} actions={<><Button icon="edit" onClick={() => setEdit(true)}>Edit numbers</Button><Button kind="main" onClick={() => go("funding")}>Compare funding options</Button></>}>{founderHeadline(r)}</Lead>
      <Checks go={go} items={founderChecks(ws.data, ws.plan, r, ws.currency)} />
      <NextSteps go={go} />
      <SinceLast results={[r.today.runway, r.today.netBurn, r.ownershipNow]} />
      <div className="grid gap-4 @3xl:grid-cols-12">
        <div className="grid content-start gap-4 @3xl:col-span-8 @3xl:grid-cols-3">
          <Tile calc={r.plan.runway} before={r.today.runway} label="Runway" tone="orange" big means="How long your cash lasts with this plan." />
          <Tile calc={r.plan.netBurn} before={r.today.netBurn} label="Net burn a month" means="What you spend beyond what you earn, in the first month." />
          <Tile calc={r.ownershipAfter} before={r.ownershipNow} label={r.round ? "You keep" : "You own"} tone="blue" means={r.round ? "Your share of the company after the round." : "Your share of the company today."} />
          <Section title="Cash forecast" className="@3xl:col-span-3" action={<p className="text-sm text-soft">{r.plan.cashOut.value.kind === "date" && "Runs out "}<Num calc={r.plan.cashOut} className="font-semibold !text-ink" /></p>}><CashChart plan={r.plan.months.slice(0, span)} base={r.today.months.slice(0, span)} events={r.events} currency={ws.currency} asOf={ws.data.asOf} height={330} /></Section>
        </div>
        <Section title="Try a change" className="@3xl:col-span-4" action={<Button small kind="ghost" onClick={save}>Save as scenario</Button>}>
          <FounderSliders plan={ws.plan} onChange={setPlan} currency={ws.currency} />
          {(+ws.plan.raise > 0 || +ws.plan.poolPct > 0) && <div className="mt-4 space-y-4 border-t border-line pt-4"><Choice label="ESOP pool is counted" value={ws.plan.poolMode} onChange={(poolMode) => setPlan({ ...ws.plan, poolMode })} options={[["post", "Post-money"], ["pre", "Pre-money"]]} />
            <Slider label="Round closes in" value={ws.plan.closeMonth} onChange={(closeMonth) => setPlan({ ...ws.plan, closeMonth })} min={1} max={24} step={1} format={(v) => formatMonth(addMonths(ws.data.asOf, +v - 1))} /></div>}
        </Section>
        <Section title="Who owns the company" className="@3xl:col-span-6" action={r.round ? <Choice label="When" hideLabel value={when} onChange={setWhen} options={[["now", "Today"], ["after", "After round"]]} /> : <Button small kind="ghost" onClick={() => go("ownership")}>Edit owners</Button>}>
          <Donut parts={slices.map((s) => ({ id: s.id, name: s.name, calc: s[side], color: s.color }))} center={<><span className="display text-3xl font-bold">{formatValue(me.value)}</span><span className="text-[13px] text-soft">is yours</span></>} note={r.round ? "The new investor and the ESOP pool take a share from everyone else." : undefined} /></Section>
        <Section title="The next 12 months" note="With this plan." className="@3xl:col-span-6"><div className="grid gap-6 @xl:grid-cols-2"><MiniBars label="Money out" rows={bars("moneyOut")} color="var(--c-blue)" /><MiniBars label="Cash left" rows={bars("closing")} color="var(--c-green)" /></div></Section>
      </div>
      <Questions plan={ws.plan} setPlan={setPlan} asks={(mine) => [{ name: "Revenue stops growing", icon: "profit", change: { growthPct: "0" } }, { name: "We hire 2 more people", icon: "hiring", change: { extraHires: String(+mine.extraHires + 2) } }, ...(+mine.raise > 0 ? [{ name: "The round closes 6 months later", icon: "funding", change: { closeMonth: String(Math.min(24, +mine.closeMonth + 6)) } }, { name: "We don’t raise", icon: "shield", change: { raise: "0", poolPct: "0" } }] as Ask<FounderScenario>[] : [])]} result={(p) => ({ ...founderModel(ws.data, p, ws.currency).plan.runway, label: "Runway" })} />
      {ws.scenarios.length > 0 && <Section title="Saved scenarios" action={<Button small kind="ghost" onClick={() => go("scenarios")}>Open scenarios</Button>}><Compare columns={ws.scenarios.slice(0, 3).map((s) => founderColumn(s, ws.data, ws.currency))} rows={FOUNDER_ROWS} /></Section>}
      {edit && <Numbers onClose={() => setEdit(false)} />}
    </>
  );
}

export const FOUNDER_ROWS = ["Runway", "Cash-out date", "My ownership", "New investor stake", "ESOP pool", "My exit proceeds"];
export function founderColumn(s: Saved<FounderScenario>, data: Parameters<typeof founderModel>[0], currency: Currency) {
  const r = founderModel(data, s.plan, currency);
  const none = (label: string) => ({ ...r.ownershipNow, label, value: { kind: "status" as const, code: "none" as const, text: "No round" }, working: "This scenario has no funding round.", formula: "Only applies when money is raised" });
  const f = (v: string) => formatMoney(new D(v || 0), currency);
  return { id: s.id, name: s.name, note: +s.plan.raise > 0 ? `${f(s.plan.raise)} at ${f(s.plan.preMoney)} pre-money` : "No round", results: [r.plan.runway, r.plan.cashOut, r.ownershipAfter, r.round?.investorPct ?? none("New investor stake"), r.round?.pool ?? none("ESOP pool"), r.exitAfter] };
}

function Numbers({ onClose }: { onClose: () => void }) {
  const { ws, setData } = useWS("founder");
  const d = ws.data;
  return (
    <Dialog title="Your numbers" onClose={onClose}>
      <div className="space-y-4"><p className="text-sm text-soft">{ws.currency === "INR" ? "You can type 60 lakh, 2.5 cr or 60,00,000." : "You can type 450K, 1.2M or 450,000."} Changes save as you go.</p>
        <MoneyField label="Cash in the bank" value={d.cash} onChange={(cash) => setData({ cash })} hint="All bank balances you can use, not counting money still owed to you." />
        <MoneyField label="Monthly revenue" value={d.revenue} onChange={(revenue) => setData({ revenue })} hint="Enter 0 if you have none yet." />
        <MoneyField label="Monthly expenses" value={d.expenses} onChange={(expenses) => setData({ expenses })} hint="Everything you pay in a normal month, including salaries, tax and payment fees." />
        <TextField label="These numbers are from" type="date" value={d.asOf} onChange={(asOf) => asOf && setData({ asOf })} />
        <div className="flex justify-end"><Button kind="main" onClick={onClose}>Done</Button></div></div>
    </Dialog>
  );
}

export function Funding() {
  const { ws, set, setPlan } = useWS("founder");
  const opts = ws.options;
  const f = (v: string) => formatMoney(new D(v || 0), ws.currency), rg = rangeFor(ws.currency);
  const change = (id: string, patch: Partial<FounderScenario>) => set({ options: opts.map((o) => (o.id === id ? { ...o, plan: { ...o.plan, ...patch } } : o)) });
  const full = (p: FounderScenario) => fundingPlan(ws.plan, p);
  const seen = opts.map((o) => ({ id: o.id, name: o.name, r: founderModel(ws.data, full(o.plan), ws.currency) }));
  const all = [...opts.map((o) => ({ ...o, plan: full(o.plan) })), { id: "none", name: "Don’t raise", plan: { ...ws.plan, raise: "0", poolPct: "0" } }], fit = decideFounder(ws.data, all, ws.goal ?? DEFAULT_GOAL, ws.currency);
  const add = () => set({ options: [...opts, { id: newId(), name: `Option ${opts.length + 1}`, plan: { ...ws.plan, raise: +ws.plan.raise > 0 ? ws.plan.raise : String(rg.raise / 5) } }] });
  return (
    <>
      <Lead note="More money now usually means a smaller share later. Each option uses your cash, growth and hiring plan." actions={opts.length < 3 ? <Button icon="plus" onClick={add}>Add an option</Button> : undefined}>{!opts.length ? "What would a round cost you, and what would it buy?" : fit.best ? `${fit.best.name} fits your goal best.` : "No option here meets your goal yet."}</Lead>
      {!opts.length ? <Empty title="No funding options yet" action={<Button kind="main" onClick={add}>Add your first option</Button>}>Add up to three possible rounds to see runway and ownership next to each other.</Empty> : (
        <><Goal options={all} /><div className="grid gap-4 @3xl:grid-cols-3">{opts.map((o) => (
          <Section key={o.id}><div className="mb-4 flex items-center gap-2"><input aria-label="Option name" value={o.name} maxLength={40} onChange={(e) => { const name = e.currentTarget.value; set({ options: opts.map((x) => (x.id === o.id ? { ...x, name } : x)) }); }} className="min-w-0 flex-1 rounded-sm bg-transparent py-0.5 text-[15px] font-semibold hover:bg-sunken" /><RemoveButton label={`Remove ${o.name}`} onClick={() => set({ options: opts.filter((x) => x.id !== o.id) })} /></div>
            <div className="space-y-4"><Slider label="Raise" value={o.plan.raise} onChange={(raise) => change(o.id, { raise })} min={0} max={rg.raise} step={rg.step} format={f} exact currency={ws.currency} /><Slider label="Pre-money" value={o.plan.preMoney} onChange={(preMoney) => change(o.id, { preMoney })} min={rg.step * 5} max={rg.pre} step={rg.step * 5} format={f} exact currency={ws.currency} /><Slider label="ESOP pool" value={o.plan.poolPct} onChange={(poolPct) => change(o.id, { poolPct })} min={0} max={25} step={0.5} format={(v) => `${v}%`} />
              <Choice hideLabel label={`ESOP pool in ${o.name}`} value={o.plan.poolMode} onChange={(poolMode) => change(o.id, { poolMode })} options={[["post", "Post-money"], ["pre", "Pre-money"]]} /><Button small onClick={() => setPlan({ ...ws.plan, raise: o.plan.raise, preMoney: o.plan.preMoney, poolPct: o.plan.poolPct, poolMode: o.plan.poolMode })}>Try in my plan</Button></div></Section>))}</div>
          <div className="grid gap-4 @3xl:grid-cols-2"><Section title="How long cash lasts"><RowBars color="var(--c-orange)" rows={seen.map((x) => ({ id: x.id, name: x.name, calc: x.r.plan.runway }))} /></Section><Section title="How much you keep"><RowBars color="var(--c-blue)" rows={seen.map((x) => ({ id: x.id, name: x.name, calc: x.r.ownershipAfter }))} /></Section></div>
          <Section title="Side by side" note={SAME_EXIT}><Compare rows={FOUNDER_ROWS} columns={opts.map((o) => founderColumn({ ...o, plan: full(o.plan) }, ws.data, ws.currency))} /></Section></>
      )}
      <Notice><strong>Pre-money or post-money pool?</strong> A 10% post-money pool is 10% of the company after the round, and existing owners give up all of it. A 10% pre-money pool is 10% before the round, so the new investor dilutes it too.</Notice>
    </>
  );
}

/** Raising is meant to make the company worth more, so exit rows at one price would flatter "no round" without this note. */
export const SAME_EXIT = "The exit row assumes the company sells for the same price every time. A round is meant to raise that price, so don’t judge by this row alone.";

function Goal({ options }: { options: Saved<FounderScenario>[] }) {
  const { ws, set, setPlan } = useWS("founder"), { say } = useApp(), goal = ws.goal ?? DEFAULT_GOAL, put = (g: Partial<FounderGoal>) => set({ goal: { ...goal, ...g } });
  const d = useMemo(() => decideFounder(ws.data, options, goal, ws.currency), [ws.data, options, goal, ws.currency]), top = d.list[0]!, [cash, own] = top.results as [typeof top.results[0], typeof top.results[0]];
  const other = d.list.slice(1).find((v) => v.misses.length || v.meets), names = { cash: `cash lasts less than ${goal.months} months`, share: `you keep less than ${goal.share}%` } as Record<string, string>;
  const pick = options.find((o) => o.id === top.id)!, before = ws.plan;
  return <Section title="Which one fits you?" note="You set the goal. finxan checks every option against it, including not raising."><div className="grid gap-6 @3xl:grid-cols-2"><div className="space-y-5">
    <Choice label="What matters more?" value={goal.first} onChange={(first) => put({ first })} options={[["cash", "Cash lasting longer"], ["share", "Keeping more of it"]]} />
    <Slider label="Cash must last at least" value={goal.months} onChange={(months) => put({ months })} min={0} max={48} step={1} format={(v) => `${v} months`} hint="Many founders aim for 18 to 24 months after a round." /><Slider label="I want to keep at least" value={goal.share} onChange={(share) => put({ share })} min={0} max={100} step={1} format={(v) => (+v ? `${v}%` : "No limit")} /></div>
    <Fit good={!!d.best} title={d.best ? `${top.name} fits your goal best` : `Nothing here meets both limits`} action={<Button small kind="main" onClick={() => { setPlan({ ...ws.plan, ...fundingPlan(ws.plan, pick.plan) }); say({ text: `${top.name} is now in your plan.`, undo: () => setPlan(before) }); }}>Use in my plan</Button>}>
      <p>{d.best ? "" : `${top.name} comes closest, but ${top.misses.map((m) => names[m]).join(" and ")}. `}Cash {cash.value.kind !== "months" ? "doesn’t run out" : <>lasts <Num calc={cash} className="font-semibold" /></>}, and you keep <Num calc={own} className="font-semibold" />.</p>
      {other && <p className="text-soft">Next is {other.name}: cash {other.results[0]!.value.kind === "months" ? `lasts ${formatValue(other.results[0]!.value)}` : "doesn’t run out"}, and you keep {formatValue(other.results[1]!.value)}{other.misses.length ? `. It’s ruled out because ${other.misses.map((m) => names[m]).join(" and ")}` : ""}.</p>}
      <p className="text-soft">This checks your numbers only. Terms, control and who the investor is matter too.</p></Fit></div></Section>;
}

export function Hiring() {
  const { ws, setData, setPlan, r } = useFounder();
  const hires = ws.data.hires, read = hiringRead(ws.data, ws.plan, r, ws.currency);
  const change = (id: string, p: Partial<Hire>) => setData({ hires: hires.map((h) => (h.id === id ? { ...h, ...p } : h)) });
  const add = () => setData({ hires: [...hires, { id: newId(), role: "New role", monthlyCost: { amount: ws.plan.hireCost, currency: ws.currency, source: "assumed" }, count: 1, startMonth: 2 }] });
  return (
    <>
      <Lead note="Use the full monthly cost to the company: salary, benefits, tax and equipment." actions={<Button kind="main" icon="plus" onClick={add}>Add a hire</Button>}>{read.head ?? "See what each hire does to your runway."}</Lead>
      <Meaning points={read.points} />
      <Section title="Planned hires" note="Impact shows each hire on its own, against today’s pace.">
        {!hires.length ? <Empty title="No hires planned" action={<Button onClick={add}>Add a hire</Button>}>Add a role, its monthly cost and a start date. It then appears on your cash forecast.</Empty> : (
          <Grid min={820}><thead><tr><th>Role</th><th className="r">Cost a month, each</th><th>People</th><th>Starts</th><th className="r">Yearly cost</th><th className="r">Runway impact</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{hires.map((h) => { const i = hireImpact(ws.data, h, ws.currency); return (
              <tr key={h.id}><td><input aria-label="Role" className="field min-w-36" value={h.role} maxLength={60} onChange={(e) => change(h.id, { role: e.currentTarget.value })} /></td><td><MoneyCell label={`Monthly cost for ${h.role}`} value={h.monthlyCost} onChange={(monthlyCost) => change(h.id, { monthlyCost })} /></td>
                <td><input aria-label={`People for ${h.role}`} type="number" min={1} max={500} className="field num w-20" value={h.count} onChange={(e) => change(h.id, { count: Math.min(500, Math.max(1, Math.round(e.currentTarget.valueAsNumber) || 1)) })} /></td>
                <td><select aria-label={`Start month for ${h.role}`} className="field w-28" value={h.startMonth} onChange={(e) => change(h.id, { startMonth: +e.currentTarget.value })}>{Array.from({ length: 24 }, (_, m) => <option key={m} value={m + 1}>{formatMonth(addMonths(ws.data.asOf, m))}</option>)}</select></td>
                <td className="r"><Num calc={i.yearly} /></td><td className="r"><Num calc={i.change} /></td><td className="r"><RemoveButton label={`Remove ${h.role}`} onClick={() => setData({ hires: hires.filter((x) => x.id !== h.id) })} /></td></tr>); })}</tbody></Grid>)}
      </Section>
      <div className="grid gap-5 @3xl:grid-cols-[1fr_330px]"><Section title="Cash with your hiring plan"><CashChart plan={r.plan.months.slice(0, 24)} base={r.today.months.slice(0, 24)} events={r.events} currency={ws.currency} asOf={ws.data.asOf} /></Section>
        <Section title="Extra hires, starting now" note="A quick way to test team size without naming roles."><div className="space-y-4"><Slider label="Extra hires" value={ws.plan.extraHires} onChange={(extraHires) => setPlan({ ...ws.plan, extraHires })} min={0} max={15} step={1} format={(v) => (+v ? v : "None")} /><Slider label="Monthly cost, each" value={ws.plan.hireCost} onChange={(hireCost) => setPlan({ ...ws.plan, hireCost })} min={0} max={rangeFor(ws.currency).hire} step={rangeFor(ws.currency).hire / 50} format={(v) => formatMoney(new D(v || 0), ws.currency)} exact currency={ws.currency} /></div></Section></div>
    </>
  );
}

const KINDS: [Holder["kind"], string][] = [["founder", "Founder"], ["investor", "Investor"], ["pool", "ESOP pool"], ["other", "Other"]];
export function Ownership() {
  const { ws, setData, setPlan, r } = useFounder();
  const hs = ws.data.holders;
  const total = hs.reduce((s, h) => s.plus(/^\d+(\.\d+)?$/.test(h.pct.value) ? h.pct.value : 0), new D(0));
  const change = (id: string, p: Partial<Holder>) => setData({ holders: hs.map((h) => (h.id === id ? { ...h, ...p } : h)) });
  const m = (a: string): MoneyInput => ({ amount: a, currency: ws.currency, source: "assumed" });
  const own = r.ownershipAfter.value;
  return (
    <>
      <Lead note="Count every share, including the ESOP pool set aside for employees. Investors call this fully diluted.">{r.round && own.kind === "percent" ? <>You own {Num1(r.ownershipNow)} now and {Num1(r.ownershipAfter)} after the round.</> : known(r) ? <>You own {Num1(r.ownershipNow)} of the company.</> : "Who owns the company today, and what an exit would pay you."}</Lead>
      <Meaning points={ownershipRead(r, ws.plan, ws.currency)} />
      <Section title="Owners today" action={<Button small icon="plus" onClick={() => setData({ holders: [...hs, { id: newId(), name: "New owner", kind: "other", pct: { value: "0", source: "entered" } }] })}>Add owner</Button>}>
        <Grid min={560}><thead><tr><th>Name</th><th>Type</th><th>This is me</th><th className="r">Share, %</th><th><span className="sr-only">Remove</span></th></tr></thead><tbody>{hs.map((h) => (
          <tr key={h.id}><td><input aria-label="Owner name" className="field" value={h.name} maxLength={60} onChange={(e) => change(h.id, { name: e.currentTarget.value })} /></td><td><select aria-label={`Type for ${h.name}`} className="field w-32" value={h.kind} onChange={(e) => change(h.id, { kind: e.currentTarget.value as Holder["kind"] })}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></td><td><input type="radio" name="me" aria-label={`${h.name} is me`} checked={!!h.me} onChange={() => setData({ holders: hs.map((x) => ({ ...x, me: x.id === h.id })) })} className="size-4 accent-[var(--act)]" /></td>
            <td><input aria-label={`Share for ${h.name}`} type="number" min={0} max={100} step="any" className="field num ml-auto block w-28 text-right" value={h.pct.value} onChange={(e) => change(h.id, { pct: { value: e.currentTarget.value, source: "entered" } })} /></td><td className="r"><RemoveButton label={`Remove ${h.name}`} onClick={() => setData({ holders: hs.filter((x) => x.id !== h.id) })} /></td></tr>))}</tbody></Grid>
        {!total.minus(100).abs().lte("0.01") && <div className="mt-3"><Notice tone="warn">Shares add up to {total.toDecimalPlaces(2).toFixed()}%. They need to reach 100% before finxan can work out a round.</Notice></div>}
      </Section>
      <Section title="Before and after the round"><FounderOwnership data={ws.data} result={r} /></Section>
      <Section title="What an exit would pay you" note="Version 1 ignores liquidation preferences. If your investors have them, you could receive less, especially at lower exit values."><ExitTable own={own.kind === "percent" ? own.value : null} currency={ws.currency} m={m} exit={ws.plan.exitValue} onExit={(exitValue) => setPlan({ ...ws.plan, exitValue })} /></Section>
    </>
  );
}
const known = (r: ReturnType<typeof founderModel>) => r.ownershipNow.value.kind === "percent";
const Num1 = (c: Parameters<typeof Num>[0]["calc"]) => <Num calc={c} className="!font-semibold" />;

function ExitTable({ own, currency, m, exit, onExit }: { own: string | null; currency: Currency; m: (a: string) => MoneyInput; exit: string; onExit: (v: string) => void }) {
  if (own === null) return <p className="text-sm text-soft">Complete the owners table to see this.</p>;
  const values = [...new Set([new D(exit || 0).div(4).toFixed(), new D(exit || 0).div(2).toFixed(), exit || "0", new D(exit || 0).times(2).toFixed()])];
  return <div className="grid gap-6 md:grid-cols-[280px_1fr]"><Slider label="Company sold for" value={exit} onChange={onExit} min={0} max={rangeFor(currency).exit} step={rangeFor(currency).exit / 100} format={(v) => formatMoney(new D(v || 0), currency)} exact currency={currency} />
    <Grid min={0}><thead><tr><th>Company sold for</th><th className="r">You receive</th></tr></thead><tbody>{values.map((v) => <tr key={v} className={v === exit ? "font-semibold" : undefined}><td>{formatMoney(new D(v), currency)}</td><td className="r"><Num calc={exitProceeds(m(v), { value: own, source: "calculated" }, currency)} /></td></tr>)}</tbody></Grid></div>;
}
