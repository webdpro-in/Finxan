import { currencySize, cashRead, loansRead, ownerChecks, pricingRead, profitRead, type Currency, D, breakEvenUnits, daysBetween, emi, formatDate, formatMoney, formatMonth, formatValue, loanSchedule, ownerModel, totalInterest, unitsToKeepProfit, type Bill, type Calc, type Loan, type MoneyInput, type NumInput, type OwnerResult, type OwnerScenario } from "@finxan/engine";
import { Button, Compare, Dialog, Donut, Empty, FlowChart, MiniBars, RowBars, MoneyCell, MoneyField, Notice, Num, NumField, Section, Slider, TextField, Tile, cx, Grid } from "@finxan/ui";
import { useMemo, useState } from "react";
import { hasNumbers, newId, today, useApp, useWS, type OwnerWS, type Saved } from "../model";
import { Checks, Lead, Meaning, NextSteps, Questions, RemoveButton, SinceLast } from "../parts";

type Go = { go: (p: string) => void };
const useOwner = () => { const w = useWS("owner"); const r = useMemo(() => ownerModel(w.ws.data, w.ws.plan, w.ws.currency), [w.ws.data, w.ws.plan, w.ws.currency]); return { ...w, r }; };
const limitFor = (c: Currency) => { if (c === "INR") return { loan: 5_000_000, buy: 3_000_000, hire: 200_000, step: 50_000 }; const k = currencySize(c); return { loan: 500_000 * k, buy: 300_000 * k, hire: 15_000 * k, step: 5_000 * k }; };
const pctText = (v: string) => `${+v > 0 ? "+" : ""}${v.replace("-", "−")}%`;

function headline(r: OwnerResult): string {
  const c = r.cushion.value, low = r.plan.lowest.value;
  if (c.kind !== "money" || low.kind !== "money") return formatValue(low.kind === "money" ? c : low);
  const n = new D(c.amount), lowest = formatValue(low);
  if (new D(low.amount).lt(0)) return `With this plan you would run short. Your lowest cash would be ${lowest}.`;
  return n.lt(0) ? `Your cash would dip to ${lowest}, which is ${formatMoney(n.abs(), c.currency)} below your safety level.` : `Your cash would stay above ${lowest}, which is ${formatMoney(n, c.currency)} over your safety level.`;
}

function Sliders({ ws, setPlan }: { ws: OwnerWS; setPlan: (p: OwnerScenario) => void }) {
  const p = ws.plan, l = limitFor(ws.currency), set = (k: keyof OwnerScenario) => (v: string) => setPlan({ ...p, [k]: v }), f = (v: string) => (+v ? formatMoney(new D(v), ws.currency) : "None");
  return <div className="space-y-4">
    <Slider label="Price" value={p.pricePct} onChange={set("pricePct")} min={-30} max={30} step={1} format={pctText} /><Slider label="Number of sales" value={p.volumePct} onChange={set("volumePct")} min={-50} max={50} step={1} format={pctText} /><Slider label="Costs" value={p.costPct} onChange={set("costPct")} min={-30} max={30} step={1} format={pctText} />
    <Slider label="New loan" value={p.newLoan} onChange={set("newLoan")} min={0} max={l.loan} step={l.step} format={f} exact currency={ws.currency} hint={+p.newLoan > 0 ? `At ${p.loanRatePct}% a year for ${p.loanMonths} months` : undefined} /><Slider label="New hire, cost a month" value={p.hireCost} onChange={set("hireCost")} min={0} max={l.hire} step={l.step / 10} format={f} exact currency={ws.currency} /><Slider label="One-time purchase" value={p.purchase} onChange={set("purchase")} min={0} max={l.buy} step={l.step / 2} format={f} exact currency={ws.currency} />
  </div>;
}

export function Overview({ go }: Go) {
  const { ws, set, setPlan, r } = useOwner();
  const [edit, setEdit] = useState(false), [afford, setAfford] = useState(false);
  const d = ws.data, blank = !d.cash.amount || !d.price.amount || !d.units.value || !d.unitCost.amount || !d.fixedCosts.amount;
  const upcoming = [...d.payables.map((b) => ({ id: b.id, name: b.party, amount: b.amount, due: b.due })), ...d.loans.filter((l) => +l.monthsLeft.value > 0).map((l) => ({ id: l.id, name: `${l.name} payment`, amount: l.emi, due: l.nextDue }))].sort((a, b) => a.due.localeCompare(b.due));
  const simple = !!ws.simple, l = limitFor(ws.currency), buy = String(l.step * 10), v = r.plan.profit.value, loss = v.kind === "money" && new D(v.amount).lt(0);
  const { say } = useApp(), save = () => { const before = ws.scenarios; set({ scenarios: [...before, { id: newId(), name: `Plan ${before.length + 1}`, plan: ws.plan }] }); say({ text: "Plan saved.", undo: () => set({ scenarios: before }) }); };
  const bars = r.plan.months.map((m) => ({ name: formatMonth(m.start), size: Math.max(0, Number(m.closing)), text: formatMoney(new D(m.closing), ws.currency) }));
  if (blank) return <><Empty title="Add your basic numbers to begin" action={<Button kind="main" onClick={() => setEdit(true)}>Add my numbers</Button>}>finxan needs your cash, sales and costs. It won&rsquo;t guess any of them.</Empty>{edit && <Numbers onClose={() => setEdit(false)} />}</>;
  return (
    <>
      <Lead note="This looks 12 months ahead. Select any number to see how it was worked out." actions={<><Button icon="edit" onClick={() => setEdit(true)}>Edit numbers</Button><Button kind="main" onClick={() => setAfford(true)}>Can I afford this?</Button></>}>{headline(r)}</Lead>
      <Checks go={go} items={ownerChecks(ws.data, r, !!ws.simple)} />
      <NextSteps go={go} />
      {simple && <Notice action={<Button small onClick={() => setEdit(true)}>Add details</Button>}>finxan treats all your costs as fixed for now. Add your price and cost per sale to see break-even and test prices more accurately.</Notice>}
      <SinceLast results={[r.today.profit, r.today.lowest, r.cash]} />
      <div className="grid gap-4 @3xl:grid-cols-12">
        <div className="grid content-start gap-4 @3xl:col-span-8 @3xl:grid-cols-3">
          <Tile calc={r.plan.profit} before={r.today.profit} label="Net profit a month" tone="orange" big means={loss ? "You spend more than you earn." : "What you keep after costs."} />
          <Tile calc={r.plan.lowest} before={r.today.lowest} label="Lowest cash ahead" means="The smallest month-end balance in the next 12 months." />
          <Tile calc={r.cash} label="Cash today" tone="green" means="What you can use right now." />
          <Section title="Money in and money out" className="@3xl:col-span-3"><FlowChart months={r.plan.months} currency={ws.currency} height={330} /></Section>
        </div>
        <Section title="Try a change" className="@3xl:col-span-4" action={<Button small kind="ghost" onClick={save}>Save this plan</Button>}><Sliders ws={ws} setPlan={setPlan} /></Section>
        <Section title="A normal month" className="@3xl:col-span-6"><Donut parts={[{ id: "e", name: "Costs", calc: r.plan.expenses, color: "var(--c-orange)" }, { id: "p", name: loss ? "Loss" : "Profit", calc: loss ? null : r.plan.profit, color: "var(--c-blue)" }]} center={<><span className="display text-3xl font-bold">{formatValue(r.plan.margin.value)}</span><span className="text-[13px] text-soft">margin</span></>} note={<>From sales of <Num calc={r.plan.revenue} className="!text-[13px]" /> a month.</>} /></Section>
        <Section title="Cash at the end of each month" note="With your plan." className="@3xl:col-span-6"><MiniBars label="Cash left" rows={bars} color="var(--c-green)" /></Section>
      </div>
      <Questions plan={ws.plan} setPlan={setPlan} asks={(mine) => [{ name: "Sales drop 20%", icon: "profit", change: { volumePct: "-20" } }, { name: "Costs go up 10%", icon: "cashflow", change: { costPct: "10" } }, { name: "I raise prices 5%", icon: "pricing", change: { pricePct: "5" } }, { ...(+mine.purchase > 0 ? { name: `I skip the ${formatMoney(new D(mine.purchase), ws.currency)} purchase`, change: { purchase: "0" } } : { name: `I spend ${formatMoney(new D(buy), ws.currency)} once`, change: { purchase: buy } }), icon: "card", show: (p) => ({ ...ownerModel(ws.data, p, ws.currency).plan.lowest, label: "Lowest cash" }) }]} result={(p) => ({ ...ownerModel(ws.data, p, ws.currency).plan.profit, label: "Monthly profit" })} />
      <div className="grid gap-5 @3xl:grid-cols-2"><Section title="Payments due to me" action={<Button small kind="ghost" onClick={() => go("cashflow")}>Edit</Button>}><DueList items={d.receivables.map((b) => ({ id: b.id, name: b.party, amount: b.amount, due: b.due })).sort((a, b) => a.due.localeCompare(b.due))} empty="Nobody owes you money right now." asOf={d.asOf} /></Section><Section title="Bills and loan payments coming up" action={<Button small kind="ghost" onClick={() => go("cashflow")}>Edit</Button>}><DueList items={upcoming} empty="No bills or loan payments listed." asOf={d.asOf} /></Section></div>
      {ws.scenarios.length > 0 && <Section title="Saved plans" action={<Button small kind="ghost" onClick={() => go("scenarios")}>Open plans</Button>}><Compare columns={ws.scenarios.slice(0, 3).map((s) => ownerColumn(s, ws))} rows={ownerRows(ws)} /></Section>}
      {edit && <Numbers onClose={() => setEdit(false)} />}
      {afford && <Afford onClose={() => setAfford(false)} />}
    </>
  );
}

/** Shown on any page that can't answer yet. It always offers the way forward. */
function NeedNumbers({ title }: { title: string }) {
  const [edit, setEdit] = useState(false);
  return <><Lead>{title}</Lead><Empty title="Add your sales, costs and cash first" action={<Button kind="main" onClick={() => setEdit(true)}>Add my numbers</Button>}>Then this page can answer.</Empty>{edit && <Numbers onClose={() => setEdit(false)} />}</>;
}
function DueList({ items, empty, asOf }: { items: { id: string; name: string; amount: MoneyInput; due: string }[]; empty: string; asOf: string }) {
  if (!items.length) return <p className="py-2 text-sm text-soft">{empty}</p>;
  const when = (iso: string) => { if (!iso) return "No date"; const n = daysBetween(asOf, iso); return n < 0 ? `${-n} days overdue` : n === 0 ? "Due today" : `Due ${formatDate(iso)}`; };
  return <ul className="divide-y divide-line">{items.map((i) => <li key={i.id} className="flex items-baseline justify-between gap-4 py-2 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{i.name}</span><span className={cx("text-[13px]", i.due && i.due < asOf ? "font-medium text-bad" : "text-soft")}>{when(i.due)}</span></span><span className="num font-semibold">{formatMoney(new D(i.amount.amount || 0), i.amount.currency)}</span></li>)}</ul>;
}

const OWNER_ALL = ["Net profit a month", "Profit margin", "Lowest cash, next 12 months", "Room above safety level", "Sales to break even"];
/** Break-even is left out until the owner has given a price and cost per sale. */
export const ownerRows = (ws: OwnerWS) => (ws.simple ? OWNER_ALL.slice(0, -1) : OWNER_ALL);
export const ownerColumn = (s: Saved<OwnerScenario>, ws: OwnerWS) => {
  const r = ownerModel(ws.data, s.plan, ws.currency), p = s.plan, bits: string[] = [];
  if (+p.purchase) bits.push(`Spend ${formatMoney(new D(p.purchase), ws.currency)}`); if (+p.newLoan) bits.push(`Borrow ${formatMoney(new D(p.newLoan), ws.currency)}`); if (+p.pricePct) bits.push(`Price ${pctText(p.pricePct)}`);
  return { id: s.id, name: s.name, note: bits.join(", ") || "Custom plan", results: [r.plan.profit, r.plan.margin, r.plan.lowest, r.cushion, r.plan.breakEven] };
};

function Numbers({ onClose }: { onClose: () => void }) {
  const { ws, set, setData } = useWS("owner"); const d = ws.data;
  if (ws.simple) return <Dialog title="Your numbers" onClose={onClose}><div className="space-y-4"><p className="text-sm text-soft">Use a normal month. Changes save as you go.</p><MoneyField label="Sales a month" value={d.price} onChange={(price) => setData({ price })} /><MoneyField label="Costs a month" value={d.fixedCosts} onChange={(fixedCosts) => setData({ fixedCosts })} hint="Leave out loan payments." /><MoneyField label="Cash you have today" value={d.cash} onChange={(cash) => setData({ cash })} /><MoneyField label="Safety level" value={d.safety} onChange={(safety) => setData({ safety })} hint="The lowest cash balance you are comfortable with." />
    <Notice action={<Button small onClick={() => set({ simple: false, data: { ...d, price: { ...d.price, amount: "" }, units: { value: "", source: "entered" }, unitCost: { ...d.unitCost, amount: "", source: "entered" }, fixedCosts: { ...d.fixedCosts, amount: "" } } })}>Use price and units</Button>}>Want break-even and pricing? You&rsquo;ll re-enter sales and costs as price, units, cost per sale and fixed costs.</Notice><div className="flex justify-end"><Button kind="main" onClick={onClose}>Done</Button></div></div></Dialog>;
  return <Dialog title="Your numbers" onClose={onClose}><div className="space-y-4"><p className="text-sm text-soft">Use averages for a normal month. Changes save as you go.</p>
    <MoneyField label="Cash you have today" value={d.cash} onChange={(cash) => setData({ cash })} />
    <div className="grid gap-4 sm:grid-cols-2"><MoneyField label="Average price" value={d.price} onChange={(price) => setData({ price })} hint="What one customer pays for one item or order." /><NumField label="Sales a month" value={d.units} onChange={(units) => setData({ units })} min={0} hint="How many items or orders you sell." showSource /></div>
    <MoneyField label="Cost of each sale" value={d.unitCost} onChange={(unitCost) => setData({ unitCost })} hint="Materials, packaging, delivery and payment fees for one item." /><MoneyField label="Fixed costs a month" value={d.fixedCosts} onChange={(fixedCosts) => setData({ fixedCosts })} hint="Rent, salaries, power and anything you pay even with no sales. Leave out loan payments." /><MoneyField label="Safety level" value={d.safety} onChange={(safety) => setData({ safety })} hint="The lowest cash balance you are comfortable with." /><TextField label="These numbers are from" type="date" value={d.asOf} onChange={(asOf) => asOf && setData({ asOf })} />
    <div className="flex justify-end"><Button kind="main" onClick={onClose}>Done</Button></div></div></Dialog>;
}

function Afford({ onClose }: { onClose: () => void }) {
  const { ws, set, setPlan, r } = useOwner();
  const p = ws.plan, m = (amount: string): MoneyInput => ({ amount, currency: ws.currency, source: "assumed" }), k = (key: keyof OwnerScenario) => (v: MoneyInput) => setPlan({ ...p, [key]: v.amount || "0" }), n = (key: keyof OwnerScenario) => (v: NumInput) => setPlan({ ...p, [key]: v.value });
  const c = r.cushion.value, low = r.plan.lowest.value;
  const tone = c.kind !== "money" || low.kind !== "money" ? "info" : new D(low.amount).lt(0) ? "bad" : new D(c.amount).lt(0) ? "warn" : "good";
  return <Dialog title="Can I afford this?" onClose={onClose} wide><div className="grid gap-7 md:grid-cols-2"><div className="space-y-4"><MoneyField showSource={false} label="What does it cost, once?" value={m(p.purchase)} onChange={k("purchase")} /><MoneyField showSource={false} label="What does it add each month?" value={m(p.hireCost)} onChange={k("hireCost")} hint="A new salary, rent or subscription." /><MoneyField showSource={false} label="Will you borrow for it?" value={m(p.newLoan)} onChange={k("newLoan")} />{+p.newLoan > 0 && <div className="grid grid-cols-2 gap-3"><NumField label="Interest, % a year" value={{ value: p.loanRatePct, source: "assumed" }} onChange={n("loanRatePct")} min={0} /><NumField label="Months to repay" value={{ value: p.loanMonths, source: "assumed" }} onChange={n("loanMonths")} min={1} max={600} step={1} /></div>}</div>
    <div className="space-y-4"><Notice tone={tone}>{headline(r)}</Notice><dl className="divide-y divide-line text-sm">{[r.plan.lowest, r.cushion, r.plan.profit, ...(r.newEmi ? [r.newEmi] : []), ...(r.newInterest ? [r.newInterest] : [])].map((x) => <div key={x.id} className="flex justify-between gap-4 py-2.5"><dt className="text-soft">{x.label}</dt><dd className="font-semibold"><Num calc={x} /></dd></div>)}</dl><p className="text-[13px] text-soft">This checks your cash for 12 months. Whether it&rsquo;s worth the money is your call.</p><div className="flex flex-wrap gap-2"><Button kind="main" onClick={() => { set({ scenarios: [...ws.scenarios, { id: newId(), name: `Plan ${ws.scenarios.length + 1}`, plan: p }] }); onClose(); }}>Save to compare</Button><Button onClick={onClose}>Close</Button></div></div></div></Dialog>;
}

function Bills({ title, note, items, onChange, who, empty }: { title: string; note: string; items: Bill[]; onChange: (b: Bill[]) => void; who: string; empty: string }) {
  const { ws } = useWS("owner"); const ch = (id: string, p: Partial<Bill>) => onChange(items.map((b) => (b.id === id ? { ...b, ...p } : b))), add = () => onChange([...items, { id: newId(), party: "", amount: { amount: "", currency: ws.currency, source: "entered" }, due: today() }]);
  return <Section title={title} note={note} action={<Button small icon="plus" onClick={add}>Add</Button>}>{!items.length ? <p className="py-2 text-sm text-soft">{empty}</p> : <ul className="space-y-2">{items.map((b) => <li key={b.id} className="grid grid-cols-[1fr_7.5rem_9rem_auto] items-center gap-2 max-sm:grid-cols-2"><input aria-label={who} placeholder={who} className="field" value={b.party} maxLength={60} onChange={(e) => ch(b.id, { party: e.currentTarget.value })} /><MoneyCell label={`Amount for ${b.party || who}`} value={b.amount} onChange={(amount) => ch(b.id, { amount })} /><input type="date" aria-label={`Due date for ${b.party || who}`} className="field" value={b.due} onChange={(e) => e.currentTarget.value && ch(b.id, { due: e.currentTarget.value })} /><RemoveButton label={`Remove ${b.party || who}`} onClick={() => onChange(items.filter((x) => x.id !== b.id))} /></li>)}</ul>}</Section>;
}

export function CashFlow() {
  const { ws, setData, r } = useOwner(); const f = (v: string) => formatMoney(new D(v), ws.currency);
  if (!hasNumbers(ws)) return <NeedNumbers title="When does money come in and go out?" />;
  return <><Lead note="Includes your plan, the bills below and your loan payments.">{headline(r)}</Lead><Meaning points={cashRead(r, ws.currency)} /><Section title="Money in and money out"><FlowChart months={r.plan.months} currency={ws.currency} /></Section>
    <div className="grid gap-5 @4xl:grid-cols-2"><Bills title="Payments due to me" note="Money customers still owe you, on top of normal sales." who="Customer" empty="Nobody owes you money right now." items={ws.data.receivables} onChange={(receivables) => setData({ receivables })} /><Bills title="Bills to pay" note="One-off bills, on top of your monthly costs." who="Who to pay" empty="No bills listed." items={ws.data.payables} onChange={(payables) => setData({ payables })} /></div>
    <Section title="Month by month" action={<span className="text-sm text-soft">Lowest: <Num calc={r.plan.lowest} className="!text-ink" /></span>}>{r.plan.months.length ? <Grid min={0}><thead><tr><th>Month from</th><th className="r">Start with</th><th className="r">Money in</th><th className="r">Money out</th><th className="r">End with</th></tr></thead><tbody>{r.plan.months.map((m) => <tr key={m.month}><td>{formatMonth(m.start)}</td><td className="r">{f(m.opening)}</td><td className="r">{f(m.moneyIn)}</td><td className="r">{f(m.moneyOut)}</td><td className={cx("r font-semibold", new D(m.closing).lt(0) && "text-bad")}>{f(m.closing)}</td></tr>)}</tbody></Grid> : <p className="text-sm text-soft">Add your numbers on the Overview page to see this.</p>}</Section></>;
}

export function Profit() {
  const { ws, r } = useOwner(); const v = r.plan.profit.value;
  const rows = [r.today.revenue, r.today.expenses, r.today.profit, r.today.margin, r.today.breakEven], plan = [r.plan.revenue, r.plan.expenses, r.plan.profit, r.plan.margin, r.plan.breakEven];
  if (v.kind !== "money") return <NeedNumbers title="How much do you keep?" />;
  const hide = (c: Calc) => !!ws.simple && c.id === "break-even";
  return <><Lead note="Profit is what’s left after costs. Cash can move differently, because loans and late payments change your bank balance but not your profit.">{v.kind === "money" ? (new D(v.amount).gte(0) ? `You keep ${formatValue(v)} a month after costs.` : `You lose ${formatMoney(new D(v.amount).abs(), v.currency)} a month after costs.`) : formatValue(v)}</Lead>
    <Meaning points={profitRead(ws.data, r, ws.currency, !!ws.simple)} />
    <div className="grid gap-4 @3xl:grid-cols-3"><Tile calc={r.plan.profit} before={r.today.profit} label="Net profit a month" tone="orange" big means="Sales minus every cost." /><Tile calc={r.plan.margin} before={r.today.margin} means="How much of each sale you keep." /><Tile calc={r.plan.revenue} before={r.today.revenue} label="Sales a month" tone="green" means="Before any costs." /></div>
    <Section title="Where the money goes" note="A normal month, with your plan."><RowBars color="var(--c-blue)" rows={[{ id: "r", name: "Sales", calc: r.plan.revenue }, { id: "e", name: "Costs", calc: r.plan.expenses }, { id: "p", name: "What you keep", calc: r.plan.profit }]} /></Section>
    <Section title="Today and with your plan"><table className="grid-table"><thead><tr><th>A normal month</th><th className="r">Today</th><th className="r">With your plan</th></tr></thead><tbody>{rows.map((c, i) => !hide(c) && <tr key={c.id} className={c.id === "profit" ? "font-semibold" : undefined}><td>{c.id === "break-even" ? "Sales needed to break even" : c.label}</td><td className="r"><Num calc={c} /></td><td className="r"><Num calc={plan[i]!} /></td></tr>)}</tbody></table></Section>
    {!ws.simple && ws.data.units.value && r.today.breakEven.value.kind === "number" && <Notice>You sell {formatValue({ kind: "number", value: ws.data.units.value })} a month and need {formatValue(r.today.breakEven.value)} to cover fixed costs. Loan interest is not part of this break-even.</Notice>}</>;
}

export function Loans() {
  const { ws, setData, setPlan, r } = useOwner(); const p = ws.plan, c = ws.currency, loans = ws.data.loans, read = loansRead(ws.data, p, r, c);
  const m: MoneyInput = { amount: p.newLoan, currency: c, source: "assumed" }, rate: NumInput = { value: p.loanRatePct, source: "assumed" }, term: NumInput = { value: p.loanMonths, source: "assumed" };
  const pay = emi(m, rate, term, c), cost = totalInterest(m, rate, term, c), rows = pay.value.kind === "money" && +p.newLoan > 0 ? loanSchedule(m, rate, term, c) : [];
  const ch = (id: string, x: Partial<Loan>) => setData({ loans: loans.map((l) => (l.id === id ? { ...l, ...x } : l)) }), f = (v: string) => formatMoney(new D(v), c, "full");
  return <><Lead note="A longer loan lowers the monthly payment and raises the total interest.">{rows.length ? `Borrowing ${formatMoney(new D(p.newLoan), c)} would cost ${formatValue(pay.value, "full")} a month.` : read.head ?? "See what a loan costs before you take it."}</Lead>
    <Meaning points={read.points} />
    <Section title="New loan"><div className="grid gap-6 @3xl:grid-cols-[300px_1fr]"><div className="space-y-4"><MoneyField showSource={false} label="Loan amount" value={m} onChange={(v) => setPlan({ ...p, newLoan: v.amount || "0" })} /><NumField label="Interest, % a year" value={rate} onChange={(v) => setPlan({ ...p, loanRatePct: v.value })} min={0} /><NumField label="Months to repay" value={term} onChange={(v) => setPlan({ ...p, loanMonths: v.value })} min={1} max={600} step={1} /><dl className="divide-y divide-line border-t border-line text-sm"><div className="flex justify-between py-2.5"><dt className="text-soft">Monthly payment</dt><dd className="font-semibold"><Num calc={pay} full /></dd></div><div className="flex justify-between py-2.5"><dt className="text-soft">Total interest</dt><dd className="font-semibold"><Num calc={cost} full /></dd></div></dl></div>
      {rows.length ? <div className="max-h-96 overflow-auto rounded-md border border-line" tabIndex={0}><Grid min={0}><thead className="sticky top-0 bg-surface"><tr><th>Month</th><th className="r">Payment</th><th className="r">Interest</th><th className="r">Loan repaid</th><th className="r">Still owed</th></tr></thead><tbody>{rows.map((x) => <tr key={x.month}><td>{x.month}</td><td className="r">{f(x.payment)}</td><td className="r">{f(x.interest)}</td><td className="r">{f(x.principal)}</td><td className="r">{f(x.balance)}</td></tr>)}</tbody></Grid></div> : <Empty title="Enter a loan amount">You&rsquo;ll see each payment, how much of it is interest, and what you still owe.</Empty>}</div></Section>
    <Section title="Loans I have" action={<Button small icon="plus" onClick={() => setData({ loans: [...loans, { id: newId(), name: "Loan", balance: { amount: "", currency: c, source: "entered" }, ratePct: { value: "", source: "entered" }, emi: { amount: "", currency: c, source: "entered" }, monthsLeft: { value: "", source: "entered" }, nextDue: today() }] })}>Add loan</Button>}>{!loans.length ? <p className="py-2 text-sm text-soft">No loans listed. Add one so its payment counts in your cash flow.</p> : <Grid min={760}><thead><tr><th>Name</th><th className="r">Still owed</th><th>Interest, %</th><th className="r">Monthly payment</th><th>Months left</th><th>Next payment</th><th /></tr></thead><tbody>{loans.map((l) => <tr key={l.id}><td><input aria-label="Loan name" className="field min-w-32" value={l.name} maxLength={60} onChange={(e) => ch(l.id, { name: e.currentTarget.value })} /></td><td><MoneyCell label={`Still owed on ${l.name}`} value={l.balance} onChange={(balance) => ch(l.id, { balance })} /></td><td><input type="number" aria-label={`Interest for ${l.name}`} min={0} step="any" className="field num w-20" value={l.ratePct.value} onChange={(e) => ch(l.id, { ratePct: { value: e.currentTarget.value, source: "entered" } })} /></td><td><MoneyCell label={`EMI for ${l.name}`} value={l.emi} onChange={(v) => ch(l.id, { emi: v })} /></td><td><input type="number" aria-label={`Months left on ${l.name}`} min={0} className="field num w-20" value={l.monthsLeft.value} onChange={(e) => ch(l.id, { monthsLeft: { value: e.currentTarget.value, source: "entered" } })} /></td><td><input type="date" aria-label={`Next payment for ${l.name}`} className="field" value={l.nextDue} onChange={(e) => e.currentTarget.value && ch(l.id, { nextDue: e.currentTarget.value })} /></td><td className="r"><RemoveButton label={`Remove ${l.name}`} onClick={() => setData({ loans: loans.filter((x) => x.id !== l.id) })} /></td></tr>)}</tbody></Grid>}</Section></>;
}

export function Pricing() {
  const [edit, setEdit] = useState(false);
  const { ws, setPlan, r } = useOwner(); const d = ws.data, c = ws.currency;
  const steps = ["-10", "-5", "5", "10", "15"], at = (pct: string): MoneyInput => ({ amount: /^\d/.test(d.price.amount) ? new D(d.price.amount).times(new D(pct).div(100).plus(1)).toFixed() : "", currency: c, source: "assumed" });
  if (ws.simple || !d.price.amount) return <><Lead>What happens if you change your price?</Lead><Empty title="Add your price and units first" action={<Button kind="main" onClick={() => setEdit(true)}>Add details</Button>}>finxan needs your price, sales a month and cost of each sale to answer this.</Empty>{edit && <Numbers onClose={() => setEdit(false)} />}</>;
  const read = pricingRead(d, ws.plan, c);
  return <><Lead note="Move the slider to test another price. The answer changes with it.">{read.head ?? "What happens if you change your price?"}</Lead>
    <Meaning points={read.points} />
    <div className="grid gap-5 @3xl:grid-cols-[330px_1fr]"><Section title="Try a price"><div className="space-y-4"><Slider label="Price change" value={ws.plan.pricePct} onChange={(pricePct) => setPlan({ ...ws.plan, pricePct })} min={-30} max={30} step={1} format={pctText} /><Slider label="Sales change you expect" value={ws.plan.volumePct} onChange={(volumePct) => setPlan({ ...ws.plan, volumePct })} min={-50} max={50} step={1} format={pctText} /><dl className="divide-y divide-line border-t border-line text-sm">{[r.unitsToKeep, r.plan.profit, r.plan.margin].map((x) => <div key={x.id} className="flex justify-between gap-4 py-2.5"><dt className="text-soft">{x.label}</dt><dd className="text-right font-semibold"><Num calc={x} /></dd></div>)}</dl></div></Section>
      <Section title="Common price changes" note={d.price.amount ? `From ${formatMoney(new D(d.price.amount), c)} and ${formatValue({ kind: "number", value: d.units.value || "0" })} sales a month.` : undefined}><Grid min={0}><thead><tr><th>Change</th><th className="r">New price</th><th className="r">Sales to keep today&rsquo;s profit</th><th className="r">Sales to break even</th></tr></thead><tbody>{steps.map((s) => { const np = at(s); return <tr key={s}><td>{pctText(s)}</td><td className="r">{np.amount ? formatMoney(new D(np.amount), c) : ""}</td><td className="r"><Num calc={unitsToKeepProfit(d.price, np, d.unitCost, d.units, c)} /></td><td className="r"><Num calc={breakEvenUnits(d.fixedCosts, np, d.unitCost, c)} /></td></tr>; })}</tbody></Grid></Section></div></>;
}
