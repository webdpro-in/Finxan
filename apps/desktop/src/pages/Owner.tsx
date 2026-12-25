import { D, breakEvenUnits, daysBetween, emi, formatDate, formatMoney, formatMonth, formatValue, loanSchedule, ownerModel, totalInterest, unitsToKeepProfit, type Bill, type Loan, type MoneyInput, type NumInput, type OwnerResult, type OwnerScenario } from "@finxan/engine";
import { Button, Compare, Dialog, Empty, Figure, FlowChart, MoneyCell, MoneyField, Notice, Num, NumField, Section, Slider, Strip, TextField, cx } from "@finxan/ui";
import { useMemo, useState } from "react";
import { newId, today, useWS, type OwnerWS, type Saved } from "../model";
import { Lead, RemoveButton } from "../parts";

type Go = { go: (p: string) => void };
const useOwner = () => { const w = useWS("owner"); const r = useMemo(() => ownerModel(w.ws.data, w.ws.plan, w.ws.currency), [w.ws.data, w.ws.plan, w.ws.currency]); return { ...w, r }; };
const LIMIT = { INR: { loan: 5_000_000, buy: 3_000_000, hire: 200_000, step: 50_000 }, USD: { loan: 500_000, buy: 300_000, hire: 15_000, step: 5_000 } };
const pctText = (v: string) => `${+v > 0 ? "+" : ""}${v.replace("-", "−")}%`;

function headline(r: OwnerResult): string {
  const c = r.cushion.value, low = r.plan.lowest.value;
  if (c.kind !== "money" || low.kind !== "money") return formatValue(low.kind === "money" ? c : low);
  const n = new D(c.amount), lowest = formatValue(low);
  if (new D(low.amount).lt(0)) return `With this plan you would run short. Your lowest cash would be ${lowest}.`;
  return n.lt(0) ? `Your cash would dip to ${lowest}, which is ${formatMoney(n.abs(), c.currency)} below your safety level.` : `Your cash would stay above ${lowest}, which is ${formatMoney(n, c.currency)} over your safety level.`;
}

function Sliders({ ws, setPlan }: { ws: OwnerWS; setPlan: (p: OwnerScenario) => void }) {
  const p = ws.plan, l = LIMIT[ws.currency], set = (k: keyof OwnerScenario) => (v: string) => setPlan({ ...p, [k]: v }), f = (v: string) => (+v ? formatMoney(new D(v), ws.currency) : "None");
  return <div className="space-y-4">
    <Slider label="Price" value={p.pricePct} onChange={set("pricePct")} min={-30} max={30} step={1} format={pctText} /><Slider label="Number of sales" value={p.volumePct} onChange={set("volumePct")} min={-50} max={50} step={1} format={pctText} /><Slider label="Costs" value={p.costPct} onChange={set("costPct")} min={-30} max={30} step={1} format={pctText} />
    <Slider label="New loan" value={p.newLoan} onChange={set("newLoan")} min={0} max={l.loan} step={l.step} format={f} exact currency={ws.currency} hint={+p.newLoan > 0 ? `At ${p.loanRatePct}% a year for ${p.loanMonths} months` : undefined} /><Slider label="New hire, cost a month" value={p.hireCost} onChange={set("hireCost")} min={0} max={l.hire} step={l.step / 10} format={f} exact currency={ws.currency} /><Slider label="One-time purchase" value={p.purchase} onChange={set("purchase")} min={0} max={l.buy} step={l.step / 2} format={f} exact currency={ws.currency} />
  </div>;
}

export function Overview({ go }: Go) {
  const { ws, set, setPlan, r } = useOwner();
  const [edit, setEdit] = useState(false), [afford, setAfford] = useState(false);
  const d = ws.data, blank = !d.cash.amount || !d.price.amount || !d.units.value || !d.unitCost.amount || !d.fixedCosts.amount;
  const upcoming = [...d.payables.map((b) => ({ id: b.id, name: b.party, amount: b.amount, due: b.due })), ...d.loans.filter((l) => +l.monthsLeft.value > 0).map((l) => ({ id: l.id, name: `${l.name} EMI`, amount: l.emi, due: l.nextDue }))].sort((a, b) => a.due.localeCompare(b.due));
  return (
    <>
      {blank ? <Empty title="Add your basic numbers to begin" action={<Button kind="main" onClick={() => setEdit(true)}>Add my numbers</Button>}>finxan needs your cash, average price, sales a month and costs. It won&rsquo;t guess any of them.</Empty>
        : <Lead note="This looks 12 months ahead. Select any number to see how it was worked out." actions={<><Button icon="edit" onClick={() => setEdit(true)}>Edit numbers</Button><Button kind="main" onClick={() => setAfford(true)}>Can I afford this?</Button></>}>{headline(r)}</Lead>}
      <Strip><Figure calc={r.plan.profit} before={r.today.profit} label="Net profit a month" big /><Figure calc={r.plan.revenue} before={r.today.revenue} label="Revenue a month" /><Figure calc={r.plan.expenses} before={r.today.expenses} label="Expenses a month" /><Figure calc={r.plan.margin} before={r.today.margin} note="Profit kept from each sale" /><Figure calc={r.cash} label="Cash today" /></Strip>
      <div className="grid gap-5 xl:grid-cols-[1fr_330px]"><Section title="Money in and money out" note="With your plan, month by month."><FlowChart months={r.plan.months} currency={ws.currency} height={372} /></Section><Section title="What if?" action={<Button small kind="ghost" onClick={() => set({ scenarios: [...ws.scenarios, { id: newId(), name: `Plan ${ws.scenarios.length + 1}`, plan: ws.plan }] })}>Save this plan</Button>}><Sliders ws={ws} setPlan={setPlan} /></Section></div>
      <div className="grid gap-5 lg:grid-cols-2"><Section title="Payments due to me" action={<Button small kind="ghost" onClick={() => go("cashflow")}>Edit</Button>}><DueList items={d.receivables.map((b) => ({ id: b.id, name: b.party, amount: b.amount, due: b.due })).sort((a, b) => a.due.localeCompare(b.due))} empty="Nobody owes you money right now." asOf={d.asOf} /></Section><Section title="Bills and EMIs coming up" action={<Button small kind="ghost" onClick={() => go("cashflow")}>Edit</Button>}><DueList items={upcoming} empty="No bills or EMIs listed." asOf={d.asOf} /></Section></div>
      {ws.scenarios.length > 0 && <Section title="Saved plans" action={<Button small kind="ghost" onClick={() => go("scenarios")}>Open plans</Button>}><Compare columns={ws.scenarios.slice(0, 3).map((s) => ownerColumn(s, ws))} rows={OWNER_ROWS} /></Section>}
      {edit && <Numbers onClose={() => setEdit(false)} />}
      {afford && <Afford onClose={() => setAfford(false)} />}
    </>
  );
}

function DueList({ items, empty, asOf }: { items: { id: string; name: string; amount: MoneyInput; due: string }[]; empty: string; asOf: string }) {
  if (!items.length) return <p className="py-2 text-sm text-soft">{empty}</p>;
  const when = (iso: string) => { if (!iso) return "No date"; const n = daysBetween(asOf, iso); return n < 0 ? `${-n} days overdue` : n === 0 ? "Due today" : `Due ${formatDate(iso)}`; };
  return <ul className="divide-y divide-line">{items.map((i) => <li key={i.id} className="flex items-baseline justify-between gap-4 py-2 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{i.name}</span><span className={cx("text-[13px]", i.due && i.due < asOf ? "font-medium text-bad" : "text-soft")}>{when(i.due)}</span></span><span className="num font-semibold">{formatMoney(new D(i.amount.amount || 0), i.amount.currency)}</span></li>)}</ul>;
}

export const OWNER_ROWS = ["Net profit a month", "Profit margin", "Lowest cash, next 12 months", "Room above safety level", "Sales to break even"];
export const ownerColumn = (s: Saved<OwnerScenario>, ws: OwnerWS) => {
  const r = ownerModel(ws.data, s.plan, ws.currency), p = s.plan, bits: string[] = [];
  if (+p.purchase) bits.push(`Spend ${formatMoney(new D(p.purchase), ws.currency)}`); if (+p.newLoan) bits.push(`Borrow ${formatMoney(new D(p.newLoan), ws.currency)}`); if (+p.pricePct) bits.push(`Price ${pctText(p.pricePct)}`);
  return { id: s.id, name: s.name, note: bits.join(", ") || "Custom plan", results: [r.plan.profit, r.plan.margin, r.plan.lowest, r.cushion, r.plan.breakEven] };
};

function Numbers({ onClose }: { onClose: () => void }) {
  const { ws, setData } = useWS("owner"); const d = ws.data;
  return <Dialog title="Your numbers" onClose={onClose}><div className="space-y-4"><p className="text-sm text-soft">Use averages for a normal month. Changes save as you go.</p>
    <MoneyField label="Cash you have today" value={d.cash} onChange={(cash) => setData({ cash })} />
    <div className="grid gap-4 sm:grid-cols-2"><MoneyField label="Average price" value={d.price} onChange={(price) => setData({ price })} hint="What one customer pays for one item or order." /><NumField label="Sales a month" value={d.units} onChange={(units) => setData({ units })} min={0} hint="How many items or orders you sell." showSource /></div>
    <MoneyField label="Cost of each sale" value={d.unitCost} onChange={(unitCost) => setData({ unitCost })} hint="Materials, packaging, delivery and payment fees for one item." /><MoneyField label="Fixed costs a month" value={d.fixedCosts} onChange={(fixedCosts) => setData({ fixedCosts })} hint="Rent, salaries, power and anything you pay even with no sales. Leave out loan EMIs." /><MoneyField label="Safety level" value={d.safety} onChange={(safety) => setData({ safety })} hint="The lowest cash balance you are comfortable with." /><TextField label="These numbers are from" type="date" value={d.asOf} onChange={(asOf) => asOf && setData({ asOf })} />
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
  return <><Lead note="Includes your plan, the bills below and your loan EMIs.">{headline(r)}</Lead><Section title="Money in and money out"><FlowChart months={r.plan.months} currency={ws.currency} /></Section>
    <div className="grid gap-5 xl:grid-cols-2"><Bills title="Payments due to me" note="Money customers still owe you, on top of normal sales." who="Customer" empty="Nobody owes you money right now." items={ws.data.receivables} onChange={(receivables) => setData({ receivables })} /><Bills title="Bills to pay" note="One-off bills, on top of your monthly costs." who="Who to pay" empty="No bills listed." items={ws.data.payables} onChange={(payables) => setData({ payables })} /></div>
    <Section title="Month by month" action={<span className="text-sm text-soft">Lowest: <Num calc={r.plan.lowest} className="!text-ink" /></span>}>{r.plan.months.length ? <div className="overflow-x-auto"><table className="grid-table"><thead><tr><th>Month from</th><th className="r">Start with</th><th className="r">Money in</th><th className="r">Money out</th><th className="r">End with</th></tr></thead><tbody>{r.plan.months.map((m) => <tr key={m.month}><td>{formatMonth(m.start)}</td><td className="r">{f(m.opening)}</td><td className="r">{f(m.moneyIn)}</td><td className="r">{f(m.moneyOut)}</td><td className={cx("r font-semibold", new D(m.closing).lt(0) && "text-bad")}>{f(m.closing)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-soft">Add your numbers on the Overview page to see this.</p>}</Section></>;
}

export function Profit() {
  const { ws, r } = useOwner(); const v = r.plan.profit.value;
  const rows = [r.today.revenue, r.today.expenses, r.today.profit, r.today.margin, r.today.breakEven], plan = [r.plan.revenue, r.plan.expenses, r.plan.profit, r.plan.margin, r.plan.breakEven];
  return <><Lead note="Profit is what’s left after costs. Cash can move differently, because loans and late payments change your bank balance but not your profit.">{v.kind === "money" ? (new D(v.amount).gte(0) ? `You keep ${formatValue(v)} a month after costs.` : `You lose ${formatMoney(new D(v.amount).abs(), v.currency)} a month after costs.`) : formatValue(v)}</Lead>
    <Section title="Today and with your plan"><table className="grid-table"><thead><tr><th>A normal month</th><th className="r">Today</th><th className="r">With your plan</th></tr></thead><tbody>{rows.map((c, i) => <tr key={c.id} className={c.id === "profit" ? "font-semibold" : undefined}><td>{c.id === "break-even" ? "Sales needed to break even" : c.label}</td><td className="r"><Num calc={c} /></td><td className="r"><Num calc={plan[i]!} /></td></tr>)}</tbody></table></Section>
    {ws.data.units.value && r.today.breakEven.value.kind === "number" && <Notice>You sell {formatValue({ kind: "number", value: ws.data.units.value })} a month and need {formatValue(r.today.breakEven.value)} to cover fixed costs. Loan interest is not part of this break-even.</Notice>}</>;
}

export function Loans() {
  const { ws, setData, setPlan } = useWS("owner"); const p = ws.plan, c = ws.currency, loans = ws.data.loans;
  const m: MoneyInput = { amount: p.newLoan, currency: c, source: "assumed" }, rate: NumInput = { value: p.loanRatePct, source: "assumed" }, term: NumInput = { value: p.loanMonths, source: "assumed" };
  const pay = emi(m, rate, term, c), cost = totalInterest(m, rate, term, c), rows = pay.value.kind === "money" && +p.newLoan > 0 ? loanSchedule(m, rate, term, c) : [];
  const ch = (id: string, x: Partial<Loan>) => setData({ loans: loans.map((l) => (l.id === id ? { ...l, ...x } : l)) }), f = (v: string) => formatMoney(new D(v), c, "full");
  return <><Lead note="A longer loan lowers the monthly payment and raises the total interest.">{rows.length ? `Borrowing ${formatMoney(new D(p.newLoan), c)} would cost ${formatValue(pay.value, "full")} a month.` : "See what a loan costs before you take it."}</Lead>
    <Section title="New loan"><div className="grid gap-6 lg:grid-cols-[300px_1fr]"><div className="space-y-4"><MoneyField showSource={false} label="Loan amount" value={m} onChange={(v) => setPlan({ ...p, newLoan: v.amount || "0" })} /><NumField label="Interest, % a year" value={rate} onChange={(v) => setPlan({ ...p, loanRatePct: v.value })} min={0} /><NumField label="Months to repay" value={term} onChange={(v) => setPlan({ ...p, loanMonths: v.value })} min={1} max={600} step={1} /><dl className="divide-y divide-line border-t border-line text-sm"><div className="flex justify-between py-2.5"><dt className="text-soft">EMI</dt><dd className="font-semibold"><Num calc={pay} full /></dd></div><div className="flex justify-between py-2.5"><dt className="text-soft">Total interest</dt><dd className="font-semibold"><Num calc={cost} full /></dd></div></dl></div>
      {rows.length ? <div className="max-h-96 overflow-auto rounded-md border border-line" tabIndex={0}><table className="grid-table"><thead className="sticky top-0 bg-surface"><tr><th>Month</th><th className="r">Payment</th><th className="r">Interest</th><th className="r">Loan repaid</th><th className="r">Still owed</th></tr></thead><tbody>{rows.map((x) => <tr key={x.month}><td>{x.month}</td><td className="r">{f(x.payment)}</td><td className="r">{f(x.interest)}</td><td className="r">{f(x.principal)}</td><td className="r">{f(x.balance)}</td></tr>)}</tbody></table></div> : <Empty title="Enter a loan amount">You&rsquo;ll see each payment, how much of it is interest, and what you still owe.</Empty>}</div></Section>
    <Section title="Loans I have" action={<Button small icon="plus" onClick={() => setData({ loans: [...loans, { id: newId(), name: "Loan", balance: { amount: "", currency: c, source: "entered" }, ratePct: { value: "", source: "entered" }, emi: { amount: "", currency: c, source: "entered" }, monthsLeft: { value: "", source: "entered" }, nextDue: today() }] })}>Add loan</Button>}>{!loans.length ? <p className="py-2 text-sm text-soft">No loans listed. Add one so its EMI counts in your cash flow.</p> : <div className="overflow-x-auto"><table className="grid-table min-w-[760px]"><thead><tr><th>Name</th><th className="r">Still owed</th><th>Interest, %</th><th className="r">EMI</th><th>Months left</th><th>Next EMI</th><th /></tr></thead><tbody>{loans.map((l) => <tr key={l.id}><td><input aria-label="Loan name" className="field min-w-32" value={l.name} maxLength={60} onChange={(e) => ch(l.id, { name: e.currentTarget.value })} /></td><td><MoneyCell label={`Still owed on ${l.name}`} value={l.balance} onChange={(balance) => ch(l.id, { balance })} /></td><td><input type="number" aria-label={`Interest for ${l.name}`} min={0} step="any" className="field num w-20" value={l.ratePct.value} onChange={(e) => ch(l.id, { ratePct: { value: e.currentTarget.value, source: "entered" } })} /></td><td><MoneyCell label={`EMI for ${l.name}`} value={l.emi} onChange={(v) => ch(l.id, { emi: v })} /></td><td><input type="number" aria-label={`Months left on ${l.name}`} min={0} className="field num w-20" value={l.monthsLeft.value} onChange={(e) => ch(l.id, { monthsLeft: { value: e.currentTarget.value, source: "entered" } })} /></td><td><input type="date" aria-label={`Next EMI for ${l.name}`} className="field" value={l.nextDue} onChange={(e) => e.currentTarget.value && ch(l.id, { nextDue: e.currentTarget.value })} /></td><td className="r"><RemoveButton label={`Remove ${l.name}`} onClick={() => setData({ loans: loans.filter((x) => x.id !== l.id) })} /></td></tr>)}</tbody></table></div>}</Section></>;
}

export function Pricing() {
  const { ws, setPlan, r } = useOwner(); const d = ws.data, c = ws.currency;
  const steps = ["-10", "-5", "5", "10", "15"], at = (pct: string): MoneyInput => ({ amount: /^\d/.test(d.price.amount) ? new D(d.price.amount).times(new D(pct).div(100).plus(1)).toFixed() : "", currency: c, source: "assumed" });
  return <><Lead note="These figures show how many customers you could lose, or would need to gain, before a price change leaves you worse off.">{+ws.plan.pricePct && r.unitsToKeep.value.kind === "number" ? `With a ${pctText(ws.plan.pricePct)} price change, ${formatValue(r.unitsToKeep.value)} sales a month keep your profit the same.` : "What happens if you change your price?"}</Lead>
    <div className="grid gap-5 lg:grid-cols-[330px_1fr]"><Section title="Try a price"><div className="space-y-4"><Slider label="Price change" value={ws.plan.pricePct} onChange={(pricePct) => setPlan({ ...ws.plan, pricePct })} min={-30} max={30} step={1} format={pctText} /><Slider label="Sales change you expect" value={ws.plan.volumePct} onChange={(volumePct) => setPlan({ ...ws.plan, volumePct })} min={-50} max={50} step={1} format={pctText} /><dl className="divide-y divide-line border-t border-line text-sm">{[r.unitsToKeep, r.plan.profit, r.plan.margin].map((x) => <div key={x.id} className="flex justify-between gap-4 py-2.5"><dt className="text-soft">{x.label}</dt><dd className="text-right font-semibold"><Num calc={x} /></dd></div>)}</dl></div></Section>
      <Section title="Common price changes" note={d.price.amount ? `From ${formatMoney(new D(d.price.amount), c)} and ${d.units.value || "0"} sales a month.` : undefined}><table className="grid-table"><thead><tr><th>Change</th><th className="r">New price</th><th className="r">Sales to keep today&rsquo;s profit</th><th className="r">Sales to break even</th></tr></thead><tbody>{steps.map((s) => { const np = at(s); return <tr key={s}><td>{pctText(s)}</td><td className="r">{np.amount ? formatMoney(new D(np.amount), c) : ""}</td><td className="r"><Num calc={unitsToKeepProfit(d.price, np, d.unitCost, d.units, c)} /></td><td className="r"><Num calc={breakEvenUnits(d.fixedCosts, np, d.unitCost, c)} /></td></tr>; })}</tbody></table></Section></div></>;
}
