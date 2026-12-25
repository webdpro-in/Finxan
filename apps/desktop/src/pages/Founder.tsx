import { D, addMonths, exitProceeds, formatMonth, founderModel, hireImpact, type FounderScenario, type Hire, type Holder, type MoneyInput } from "@finxan/engine";
import { Button, CashChart, Choice, Compare, Dialog, Empty, Figure, FounderOwnership, FounderSliders, MoneyCell, MoneyField, Notice, Num, Section, Slider, Strip, TextField, founderHeadline, RANGE } from "@finxan/ui";
import { formatMoney } from "@finxan/engine";
import { useMemo, useState } from "react";
import { newId, useWS, type Saved } from "../model";
import { Lead, RemoveButton } from "../parts";

type Go = { go: (p: string) => void };
const useFounder = () => { const w = useWS("founder"); const r = useMemo(() => founderModel(w.ws.data, w.ws.plan, w.ws.currency), [w.ws.data, w.ws.plan, w.ws.currency]); return { ...w, r }; };

export function Overview({ go }: Go) {
  const { ws, set, setPlan, r } = useFounder();
  const [edit, setEdit] = useState(false);
  const [saved, setSaved] = useState(false);
  const blank = !ws.data.cash.amount || !ws.data.expenses.amount || !ws.data.revenue.amount;
  const span = r.plan.runway.value.kind === "months" ? Math.min(48, Math.max(18, Math.ceil(Number(r.plan.runway.value.value) / 6) * 6)) : 24;
  const cash = { id: "cash", label: "Cash", value: ws.data.cash.amount ? { kind: "money" as const, amount: ws.data.cash.amount, currency: ws.currency } : { kind: "status" as const, code: "missing" as const, text: "Add cash" }, formula: "Cash in your bank accounts", working: "Taken as entered", inputs: ws.data.cash.amount ? [{ label: "Cash", value: { kind: "money" as const, amount: ws.data.cash.amount, currency: ws.currency }, source: ws.data.cash.source }] : [], assumptions: [] };
  const save = () => { set({ scenarios: [...ws.scenarios, { id: newId(), name: `Plan ${ws.scenarios.length + 1}`, plan: ws.plan }] }); setSaved(true); setTimeout(() => setSaved(false), 2500); };
  return (
    <>
      {blank ? (
        <Empty title="Add three numbers to see your runway" action={<Button kind="main" onClick={() => setEdit(true)}>Add my numbers</Button>}>finxan needs your cash, monthly revenue and monthly expenses. It won&rsquo;t guess any of them.</Empty>
      ) : (
        <Lead note={r.plan.turnsPositive ? `Revenue covers expenses from month ${r.plan.turnsPositive}. Select any number to see its formula.` : "Select any number to see its formula, inputs and assumptions."} actions={<><Button icon="edit" onClick={() => setEdit(true)}>Edit numbers</Button><Button kind="main" onClick={() => go("funding")}>Compare funding options</Button></>}>{founderHeadline(r)}</Lead>
      )}
      <Strip>
        <Figure calc={r.plan.runway} before={r.today.runway} label="Runway" big />
        <Figure calc={r.plan.cashOut} before={r.today.cashOut} />
        <Figure calc={cash} note={`As of ${formatMonth(ws.data.asOf)}`} />
        <Figure calc={r.plan.netBurn} before={r.today.netBurn} label="Net burn a month" note="Expenses less revenue" />
        <Figure calc={r.ownershipAfter} before={r.ownershipNow} label={r.round ? "My ownership after round" : "My ownership"} />
      </Strip>
      <div className="grid gap-5 xl:grid-cols-[1fr_330px]">
        <Section title="Cash forecast" note="Month-end cash, with hires and rounds marked."><CashChart plan={r.plan.months.slice(0, span)} base={r.today.months.slice(0, span)} events={r.events} currency={ws.currency} asOf={ws.data.asOf} height={452} /></Section>
        <Section title="What if?" action={<Button small kind="ghost" onClick={save}>{saved ? "Saved" : "Save as scenario"}</Button>}>
          <FounderSliders plan={ws.plan} onChange={setPlan} currency={ws.currency} />
          <div className="mt-4 border-t border-line pt-4"><Choice label="ESOP pool is counted" value={ws.plan.poolMode} onChange={(poolMode) => setPlan({ ...ws.plan, poolMode })} options={[["post", "Post-money"], ["pre", "Pre-money"]]} /></div>
          <div className="mt-4"><Slider label="Round closes in" value={ws.plan.closeMonth} onChange={(closeMonth) => setPlan({ ...ws.plan, closeMonth })} min={1} max={24} step={1} format={(v) => formatMonth(addMonths(ws.data.asOf, +v - 1))} /></div>
        </Section>
      </div>
      <Section title="Who owns what" note={r.round ? "The new investor and the ESOP pool both take a share from existing owners." : "Set a raise amount or a larger pool to see how ownership changes."}><FounderOwnership data={ws.data} result={r} /></Section>
      {ws.scenarios.length > 0 && <Section title="Saved scenarios" action={<Button small kind="ghost" onClick={() => go("scenarios")}>Open scenarios</Button>}><Compare columns={ws.scenarios.slice(0, 3).map((s) => founderColumn(s, ws.data, ws.currency))} rows={FOUNDER_ROWS} /></Section>}
      {edit && <Numbers onClose={() => setEdit(false)} />}
    </>
  );
}

export const FOUNDER_ROWS = ["Runway", "Cash-out date", "My ownership", "New investor stake", "ESOP pool", "My exit proceeds"];
export function founderColumn(s: Saved<FounderScenario>, data: Parameters<typeof founderModel>[0], currency: "INR" | "USD") {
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
  const f = (v: string) => formatMoney(new D(v || 0), ws.currency), rg = RANGE[ws.currency];
  const change = (id: string, patch: Partial<FounderScenario>) => set({ options: opts.map((o) => (o.id === id ? { ...o, plan: { ...o.plan, ...patch } } : o)) });
  const add = () => set({ options: [...opts, { id: newId(), name: `Option ${opts.length + 1}`, plan: { ...ws.plan, raise: +ws.plan.raise > 0 ? ws.plan.raise : String(rg.raise / 5) } }] });
  return (
    <>
      <Lead note="Each option uses your cash, growth and hiring plan. finxan shows the trade-offs and doesn’t rank them." actions={opts.length < 3 ? <Button icon="plus" onClick={add}>Add an option</Button> : undefined}>More money now usually means a smaller share later. Compare both sides.</Lead>
      {!opts.length ? <Empty title="No funding options yet" action={<Button kind="main" onClick={add}>Add your first option</Button>}>Add up to three possible rounds to see runway and ownership next to each other.</Empty> : (
        <><div className="grid gap-4 lg:grid-cols-3">{opts.map((o) => (
          <Section key={o.id}><div className="mb-4 flex items-center gap-2"><input aria-label="Option name" value={o.name} maxLength={40} onChange={(e) => { const name = e.currentTarget.value; set({ options: opts.map((x) => (x.id === o.id ? { ...x, name } : x)) }); }} className="min-w-0 flex-1 rounded-sm bg-transparent py-0.5 text-[15px] font-semibold hover:bg-sunken" /><RemoveButton label={`Remove ${o.name}`} onClick={() => set({ options: opts.filter((x) => x.id !== o.id) })} /></div>
            <div className="space-y-4"><Slider label="Raise" value={o.plan.raise} onChange={(raise) => change(o.id, { raise })} min={0} max={rg.raise} step={rg.step} format={f} exact currency={ws.currency} /><Slider label="Pre-money" value={o.plan.preMoney} onChange={(preMoney) => change(o.id, { preMoney })} min={rg.step * 5} max={rg.pre} step={rg.step * 5} format={f} exact currency={ws.currency} /><Slider label="ESOP pool" value={o.plan.poolPct} onChange={(poolPct) => change(o.id, { poolPct })} min={0} max={25} step={0.5} format={(v) => `${v}%`} />
              <Choice hideLabel label={`ESOP pool in ${o.name}`} value={o.plan.poolMode} onChange={(poolMode) => change(o.id, { poolMode })} options={[["post", "Post-money"], ["pre", "Pre-money"]]} /><Button small onClick={() => setPlan({ ...ws.plan, raise: o.plan.raise, preMoney: o.plan.preMoney, poolPct: o.plan.poolPct, poolMode: o.plan.poolMode })}>Try in my plan</Button></div></Section>))}</div>
          <Section title="Side by side"><Compare rows={FOUNDER_ROWS} columns={opts.map((o) => founderColumn({ ...o, plan: { ...o.plan, growthPct: ws.plan.growthPct, extraHires: ws.plan.extraHires, hireCost: ws.plan.hireCost, closeMonth: ws.plan.closeMonth, exitValue: ws.plan.exitValue } }, ws.data, ws.currency))} /></Section></>
      )}
      <Notice><strong>Pre-money or post-money pool?</strong> A 10% post-money pool is 10% of the company after the round, and existing owners give up all of it. A 10% pre-money pool is 10% before the round, so the new investor dilutes it too.</Notice>
    </>
  );
}

export function Hiring() {
  const { ws, setData, setPlan, r } = useFounder();
  const hires = ws.data.hires;
  const change = (id: string, p: Partial<Hire>) => setData({ hires: hires.map((h) => (h.id === id ? { ...h, ...p } : h)) });
  const add = () => setData({ hires: [...hires, { id: newId(), role: "New role", monthlyCost: { amount: ws.plan.hireCost, currency: ws.currency, source: "assumed" }, count: 1, startMonth: 2 }] });
  return (
    <>
      <Lead note="Use the full monthly cost to the company: salary, benefits, tax and equipment." actions={<Button kind="main" icon="plus" onClick={add}>Add a hire</Button>}>{hires.length ? founderHeadline(r) : "See what each hire does to your runway."}</Lead>
      <Section title="Planned hires" note="Impact shows each hire on its own, against today’s pace.">
        {!hires.length ? <Empty title="No hires planned" action={<Button onClick={add}>Add a hire</Button>}>Add a role, its monthly cost and a start date. It then appears on your cash forecast.</Empty> : (
          <div className="overflow-x-auto"><table className="grid-table min-w-[820px]"><thead><tr><th>Role</th><th className="r">Cost a month, each</th><th>People</th><th>Starts</th><th className="r">Yearly cost</th><th className="r">Runway impact</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{hires.map((h) => { const i = hireImpact(ws.data, h, ws.currency); return (
              <tr key={h.id}><td><input aria-label="Role" className="field min-w-36" value={h.role} maxLength={60} onChange={(e) => change(h.id, { role: e.currentTarget.value })} /></td><td><MoneyCell label={`Monthly cost for ${h.role}`} value={h.monthlyCost} onChange={(monthlyCost) => change(h.id, { monthlyCost })} /></td>
                <td><input aria-label={`People for ${h.role}`} type="number" min={1} max={500} className="field num w-20" value={h.count} onChange={(e) => change(h.id, { count: Math.min(500, Math.max(1, Math.round(e.currentTarget.valueAsNumber) || 1)) })} /></td>
                <td><select aria-label={`Start month for ${h.role}`} className="field w-28" value={h.startMonth} onChange={(e) => change(h.id, { startMonth: +e.currentTarget.value })}>{Array.from({ length: 24 }, (_, m) => <option key={m} value={m + 1}>{formatMonth(addMonths(ws.data.asOf, m))}</option>)}</select></td>
                <td className="r"><Num calc={i.yearly} /></td><td className="r"><Num calc={i.change} /></td><td className="r"><RemoveButton label={`Remove ${h.role}`} onClick={() => setData({ hires: hires.filter((x) => x.id !== h.id) })} /></td></tr>); })}</tbody></table></div>)}
      </Section>
      <div className="grid gap-5 lg:grid-cols-[1fr_330px]"><Section title="Cash with your hiring plan"><CashChart plan={r.plan.months.slice(0, 24)} base={r.today.months.slice(0, 24)} events={r.events} currency={ws.currency} asOf={ws.data.asOf} /></Section>
        <Section title="Extra hires, starting now" note="A quick way to test team size without naming roles."><div className="space-y-4"><Slider label="Extra hires" value={ws.plan.extraHires} onChange={(extraHires) => setPlan({ ...ws.plan, extraHires })} min={0} max={15} step={1} format={(v) => (+v ? v : "None")} /><Slider label="Monthly cost, each" value={ws.plan.hireCost} onChange={(hireCost) => setPlan({ ...ws.plan, hireCost })} min={0} max={RANGE[ws.currency].hire} step={RANGE[ws.currency].hire / 50} format={(v) => formatMoney(new D(v || 0), ws.currency)} exact currency={ws.currency} /></div></Section></div>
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
      <Lead note="Use fully diluted shares, so the ESOP pool counts in full.">{r.round && own.kind === "percent" ? <>You own {Num1(r.ownershipNow)} now and {Num1(r.ownershipAfter)} after the round.</> : "Who owns the company today, and what an exit would pay you."}</Lead>
      <Section title="Owners today" action={<Button small icon="plus" onClick={() => setData({ holders: [...hs, { id: newId(), name: "New owner", kind: "other", pct: { value: "0", source: "entered" } }] })}>Add owner</Button>}>
        <div className="overflow-x-auto"><table className="grid-table min-w-[560px]"><thead><tr><th>Name</th><th>Type</th><th>This is me</th><th className="r">Share, %</th><th><span className="sr-only">Remove</span></th></tr></thead><tbody>{hs.map((h) => (
          <tr key={h.id}><td><input aria-label="Owner name" className="field" value={h.name} maxLength={60} onChange={(e) => change(h.id, { name: e.currentTarget.value })} /></td><td><select aria-label={`Type for ${h.name}`} className="field w-32" value={h.kind} onChange={(e) => change(h.id, { kind: e.currentTarget.value as Holder["kind"] })}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></td><td><input type="radio" name="me" aria-label={`${h.name} is me`} checked={!!h.me} onChange={() => setData({ holders: hs.map((x) => ({ ...x, me: x.id === h.id })) })} className="size-4 accent-[var(--act)]" /></td>
            <td><input aria-label={`Share for ${h.name}`} type="number" min={0} max={100} step="any" className="field num ml-auto block w-28 text-right" value={h.pct.value} onChange={(e) => change(h.id, { pct: { value: e.currentTarget.value, source: "entered" } })} /></td><td className="r"><RemoveButton label={`Remove ${h.name}`} onClick={() => setData({ holders: hs.filter((x) => x.id !== h.id) })} /></td></tr>))}</tbody></table></div>
        {!total.minus(100).abs().lte("0.01") && <div className="mt-3"><Notice tone="warn">Shares add up to {total.toDecimalPlaces(2).toFixed()}%. They need to reach 100% before finxan can work out a round.</Notice></div>}
      </Section>
      <Section title="Before and after the round"><FounderOwnership data={ws.data} result={r} /></Section>
      <Section title="What an exit would pay you" note="Version 1 ignores liquidation preferences. If your investors have them, you could receive less, especially at lower exit values."><ExitTable own={own.kind === "percent" ? own.value : null} currency={ws.currency} m={m} exit={ws.plan.exitValue} onExit={(exitValue) => setPlan({ ...ws.plan, exitValue })} /></Section>
    </>
  );
}
const Num1 = (c: Parameters<typeof Num>[0]["calc"]) => <Num calc={c} className="!font-semibold" />;

function ExitTable({ own, currency, m, exit, onExit }: { own: string | null; currency: "INR" | "USD"; m: (a: string) => MoneyInput; exit: string; onExit: (v: string) => void }) {
  if (own === null) return <p className="text-sm text-soft">Complete the owners table to see this.</p>;
  const values = [...new Set([new D(exit || 0).div(4).toFixed(), new D(exit || 0).div(2).toFixed(), exit || "0", new D(exit || 0).times(2).toFixed()])];
  return <div className="grid gap-6 md:grid-cols-[280px_1fr]"><Slider label="Company sold for" value={exit} onChange={onExit} min={0} max={RANGE[currency].exit} step={RANGE[currency].exit / 100} format={(v) => formatMoney(new D(v || 0), currency)} exact currency={currency} />
    <table className="grid-table"><thead><tr><th>Company sold for</th><th className="r">You receive</th></tr></thead><tbody>{values.map((v) => <tr key={v} className={v === exit ? "font-semibold" : undefined}><td>{formatMoney(new D(v), currency)}</td><td className="r"><Num calc={exitProceeds(m(v), { value: own, source: "calculated" }, currency)} /></td></tr>)}</tbody></table></div>;
}
