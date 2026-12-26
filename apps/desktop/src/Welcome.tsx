import { D, currencyName, currencySymbol, formatDate, formatMoney, founderModel, investorModel, ownerModel, parseAmount, type Calc, type Currency, type MoneyInput } from "@finxan/engine";
import { Button, CurrencyOptions, Field, FormulaProvider, Icon, Logo, Num, cx, type IconName } from "@finxan/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ROLE_NAME, createWorkspace, newId, sampleWorkspace, today, type Role, type Takes, type Todo, type Workspace } from "./model";
import { here, phone, store } from "./platform";

type Step = "hello" | "role" | "start" | "currency" | "n0" | "n1" | "n2" | "result" | "pay" | "ai";
const ORDER: Step[] = ["hello", "role", "start", "currency", "n0", "n1", "n2", "result", "pay", "ai"];
interface Draft { step: Step; role: Role | null; currency: Currency; n: [string, string, string]; takes: Takes[] }
const EMPTY: Draft = { step: "hello", role: null, currency: "USD", n: ["", "", ""], takes: [] };

const ROLES: [Role, IconName, string][] = [["founder", "people", "I run a startup and want to know how long our money lasts."], ["owner", "shop", "I run a business and want to know what I can afford."], ["investor", "profit", "I invest in companies and want to know my returns."]];
const ASK: Record<Role, [title: string, hint: string][]> = {
  founder: [["How much cash is in the bank?", "All the money you can use today. Leave out money still owed to you."], ["How much comes in each month?", "Your usual monthly revenue. Enter 0 if there’s none yet."], ["How much goes out each month?", "Salaries, rent, tax, tools and everything else in a normal month."]],
  owner: [["How much do you sell in a month?", "Total sales in a normal month."], ["What does it cost to run for a month?", "Stock, rent, salaries, power and fees. Leave out loan payments."], ["How much cash do you have today?", "Bank balances and cash you can use now."]],
  investor: [["How much did you invest?", "Start with one investment. You can add the rest later."], ["What is it worth today?", "Your share, at the latest value you know. finxan marks this as an estimate."], ["When did you invest?", "The date the money left your account."]],
};
const TAKES: Record<"money" | "investor", [Takes, string][]> = {
  money: [["stripe", "Stripe"], ["razorpay", "Razorpay"], ["cashfree", "Cashfree"], ["bank", "Bank transfer, UPI or cash"], ["sheet", "I keep it in a spreadsheet"], ["none", "Something else"]],
  investor: [["sheet", "In a spreadsheet"], ["bank", "In emails and documents"], ["none", "I don’t yet"]],
};
const AI = ([["key", "Answers inside finxan", "Use your own API key. Ask anything, and it can update your numbers once you approve. Your AI account is billed."], ["claude", "Claude", "Add finxan to the Claude desktop app. No API key."], ["chatgpt", "ChatGPT", "Copy a private summary into a chat. No API key."], ["ollama", "A model on this computer", "Uses Ollama. Nothing leaves your computer."], ["later", "Not now", "Everything works without AI."]] as [Todo | "later", string, string][]).filter(([id]) => !phone || id === "chatgpt" || id === "later");

/** Turns three answers into a real workspace. Anything the person didn't say is marked as assumed. */
function build(d: Draft): Workspace {
  const role = d.role!, w = createWorkspace(role, { founder: "My startup", owner: "My business", investor: "My investments" }[role], d.currency, false);
  const m = (i: number): MoneyInput => ({ amount: parseAmount(d.n[i]!) ?? "", currency: d.currency, source: "entered" });
  if (w.role === "founder") return { ...w, data: { ...w.data, cash: m(0), revenue: m(1), expenses: m(2) } };
  if (w.role === "owner") return { ...w, simple: true, data: { ...w.data, price: m(0), units: { value: "1", source: "assumed" }, unitCost: { ...m(0), amount: "0", source: "assumed" }, fixedCosts: m(1), cash: m(2) } };
  return { ...w, data: { ...w.data, holdings: [{ id: newId(), company: "My first investment", invested: m(0), date: d.n[2], ownershipPct: { value: "100", source: "assumed" }, valuation: m(1), valuationDate: today(), status: "estimated" }] } };
}
function results(w: Workspace): { main: Calc; says: string; more: Calc[] } {
  if (w.role === "founder") { const r = founderModel(w.data, w.plan, w.currency); return { main: r.today.runway, says: r.today.runway.value.kind === "months" ? "is how long your cash lasts at today’s pace." : "Your revenue covers your costs at today’s pace.", more: [r.today.netBurn, r.today.cashOut] }; }
  if (w.role === "owner") { const r = ownerModel(w.data, w.plan, w.currency), v = r.today.profit.value; return { main: r.today.profit, says: v.kind === "money" && new D(v.amount).lt(0) ? "is what you lose in a normal month." : "is what you keep in a normal month.", more: [r.today.margin, r.today.lowest] }; }
  const r = investorModel(w.data.holdings, w.plan, w.data.asOf, w.currency); return { main: r.moic, says: "is what your investment is worth now, compared with what you put in. It’s an estimate.", more: [r.irr, r.value] };
}

const SHORT: Record<Role, string[]> = { founder: ["Cash", "Comes in each month", "Goes out each month"], owner: ["Sales a month", "Costs a month", "Cash today"], investor: ["Invested", "Worth today", "Invested on"] };
const LATER: Record<Role, string> = { founder: "How long your cash lasts", owner: "What you keep each month", investor: "Your return so far" };

/** Beside the questions: the answers so far, and what they lead to. On the welcome step, an example made by the real engine. */
function Side({ d }: { d: Draft }) {
  if (d.step === "hello" || !d.role) {
    const w = sampleWorkspace("founder", "USD"); if (w.role !== "founder") return null;
    const r = founderModel(w.data, w.plan, w.currency), most = Math.max(...r.plan.months.slice(0, 12).map((m) => +m.closing));
    return <div className="hidden gap-4 @5xl:grid" aria-label="Example result">
      <div className="card tile-orange p-6"><p className="font-medium">If you raise {formatMoney(new D(w.plan.raise), w.currency)}</p><p className="mt-2"><Num calc={r.plan.runway} className="display !text-5xl font-bold" /></p><p className="mt-1">of cash, instead of <Num calc={r.today.runway} /></p></div>
      <div className="grid grid-cols-2 gap-4"><div className="card tile-blue p-5"><p className="text-sm">You keep</p><Num calc={r.ownershipAfter} className="display mt-1 !text-2xl font-bold" /></div><div className="card p-5"><p className="text-sm">Cash left</p><div className="mt-3 flex h-12 items-end gap-1" aria-hidden>{r.plan.months.slice(0, 12).map((m) => <span key={m.month} className="flex h-full flex-1 items-end rounded-xs bg-track"><span className="w-full rounded-xs bg-cgreen" style={{ height: `${Math.max(4, (+m.closing / most) * 100)}%` }} /></span>)}</div></div></div>
      <p className="text-center text-[13px] text-soft">An example with invented numbers.</p></div>;
  }
  const at = +d.step[1]!, role = d.role;
  return <aside aria-label="Your answers so far" className="card hidden p-6 @5xl:block"><dl className="space-y-1">{SHORT[role].map((name, k) => { const v = d.n[k]!, read = role === "investor" && k === 2 ? (v && formatDate(v)) : v && parseAmount(v) ? formatMoney(new D(parseAmount(v)!), d.currency) : ""; return <div key={name} className={cx("flex h-14 items-center justify-between rounded-md px-3", k === at && "bg-sunken")}><dt className={k === at ? "font-medium" : "text-soft"}>{name}</dt><dd className="num text-lg font-semibold">{read || <span className="block h-2 w-16 rounded-full bg-track" />}</dd></div>; })}</dl>
    <div className="tile-orange mt-4 rounded-lg p-5"><p className="font-semibold">{LATER[role]}</p><p className="mt-1 text-sm">{at === 2 ? "You’ll see it next." : `${2 - at + 1} answers to go.`}</p></div></aside>;
}

export function Welcome({ add, role, cancel }: { add: (w: Workspace) => void; role?: Role; cancel?: () => void }) {
  const [d, setD] = useState<Draft>({ ...EMPTY, role: role ?? null, step: role ? "currency" : cancel ? "role" : "hello" });
  const [err, setErr] = useState<string | null>(null), title = useRef<HTMLHeadingElement>(null), first = useRef(true);
  // An unfinished first setup continues where it stopped.
  useEffect(() => { if (!cancel) store.setting("setup").then((v) => { if (v) setD(JSON.parse(v)); }).catch(() => {}); }, []);
  const put = (x: Partial<Draft>) => { setErr(null); setD((o) => { const n = { ...o, ...x }; if (!cancel) store.setSetting("setup", JSON.stringify(n)).catch(() => {}); return n; }); };
  useEffect(() => { if (first.current) { first.current = false; return; } if (!/^n/.test(d.step)) title.current?.focus(); }, [d.step]);
  const at = ORDER.indexOf(d.step), back = () => { if (at === 0 || (cancel && d.step === (role ? "currency" : "role"))) return cancel?.(); put({ step: ORDER[at - 1]! }); }, next = () => put({ step: ORDER[at + 1]! });
  const finish = (w: Workspace) => { if (!cancel) store.setSetting("setup", "null").catch(() => {}); add(w); };
  const done = (ai: Todo | "later") => {
    const pay: Todo[] = d.role === "investor" ? (d.takes.includes("sheet") ? ["sheet"] : []) : d.takes.filter((t): t is "stripe" | "razorpay" | "sheet" => t === "stripe" || t === "razorpay" || t === "sheet");
    finish({ ...build(d), takes: d.takes, todo: [...pay, ...(ai === "later" ? [] : [ai])] });
  };
  const i = d.step[0] === "n" ? +d.step[1]! : -1, isDate = d.role === "investor" && i === 2;
  const answer = () => {
    if (isDate) return d.n[2] && d.n[2] < today() ? next() : setErr("Choose a date before today.");
    const v = parseAmount(d.n[i]!);
    if (v === null || v.startsWith("-")) return setErr(d.currency === "INR" ? "Try a number like 5 lakh or 5,00,000" : "Try a number like 50K or 50,000");
    if (d.role === "investor" && i === 0 && new D(v).isZero()) return setErr("Enter more than 0.");
    next();
  };
  const read = i >= 0 && !isDate ? parseAmount(d.n[i]!) : null;
  const side = d.step === "hello" || i >= 0;
  const H = ({ children, note }: { children: ReactNode; note?: ReactNode }) => <><h1 ref={title} tabIndex={-1} className="display text-4xl leading-[1.08] font-bold outline-none @2xl:text-5xl">{children}</h1>{note && <p className="mt-4 max-w-[48ch] text-base text-soft">{note}</p>}</>;
  const pick = "group flex w-full items-center gap-4 rounded-lg border border-line bg-surface p-4 text-left transition-colors hover:border-edge hover:bg-sunken aria-pressed:border-corange aria-pressed:bg-warn-wash";

  return (
    <FormulaProvider><main className="@container flex min-h-dvh flex-col">
      <header className="flex items-center gap-4 px-6 py-5 @2xl:px-10"><span className="display flex items-center gap-2.5 text-lg font-bold"><Logo size={28} />finxan</span>
        {d.step !== "hello" && <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={ORDER.length - 1} aria-valuenow={at} className="mx-auto h-1.5 w-40 overflow-hidden rounded-full bg-track @2xl:w-64"><div className="grow h-full rounded-full bg-corange" style={{ width: `${(at / (ORDER.length - 1)) * 100}%` }} /></div>}
        {cancel && <Button kind="ghost" small onClick={cancel} className="ml-auto">Cancel</Button>}</header>
      <div className={cx("mx-auto grid w-full flex-1 items-center gap-12 px-6 py-8", side ? "max-w-6xl @5xl:grid-cols-[minmax(0,1fr)_400px]" : "max-w-2xl")}><div key={d.step} className="step flex min-w-0 flex-col justify-center">
        {d.step === "hello" && <><H note={`Answer a few short questions and get your first result in under two minutes. There’s no account, and your numbers stay on this ${here}.`}>See what a money decision does before you make it.</H><div className="mt-9"><Button kind="main" className="!h-12 !px-7 !text-base" onClick={next}>Get started</Button></div></>}
        {d.step === "role" && <><H>Which one are you?</H><div className="mt-8 grid gap-3">{ROLES.map(([r, icon, text]) => <button key={r} type="button" aria-pressed={d.role === r} className={pick} onClick={() => put({ role: r, n: ["", "", ""], takes: [], step: "start" })}><span className="grid size-12 shrink-0 place-items-center rounded-md bg-sunken group-hover:bg-surface"><Icon name={icon} size={24} /></span><span className="flex-1"><span className="block text-lg font-semibold">{ROLE_NAME[r]}</span><span className="text-sm text-soft">{text}</span></span><Icon name="next" className="text-soft" /></button>)}</div></>}
        {d.step === "start" && d.role && <><H note="You can switch or start again at any time.">How would you like to begin?</H><div className="mt-8 grid gap-3 @xl:grid-cols-2"><button type="button" className={cx(pick, "!flex-col !items-start")} onClick={next}><span className="text-lg font-semibold">Use my numbers</span><span className="text-sm text-soft">Three short questions. Rough figures are fine.</span></button><button type="button" className={cx(pick, "!flex-col !items-start")} onClick={() => finish(sampleWorkspace(d.role!, d.currency))}><span className="text-lg font-semibold">Explore with sample data</span><span className="text-sm text-soft">Invented numbers, so you can look around first.</span></button></div><div className="mt-6 max-w-xs"><Field label="Show amounts in">{(a) => <select {...a} className="field" value={d.currency} onChange={(e) => put({ currency: e.currentTarget.value as Currency })}><CurrencyOptions /></select>}</Field></div></>}
        {d.step === "currency" && <><H note="You can change this whenever you like.">Which currency do you use?</H><div className="mt-8 grid grid-cols-2 gap-3 @xl:grid-cols-3">{(["USD", "EUR", "GBP", "INR", "JPY", "AUD"] as const).map((c) => <button key={c} type="button" aria-pressed={d.currency === c} className={pick} onClick={() => put({ currency: c, step: "n0" })}><span className="display min-w-8 text-3xl font-bold">{currencySymbol(c)}</span><span className="min-w-0"><span className="block font-semibold">{currencyName(c)}</span><span className="text-sm text-soft">{c}</span></span></button>)}</div><div className="mt-6 flex flex-wrap items-end gap-3"><div className="min-w-60 flex-1"><Field label="Or any other currency">{(a) => <select {...a} className="field !h-12 !text-base" value={d.currency} onChange={(e) => put({ currency: e.currentTarget.value as Currency })}><CurrencyOptions /></select>}</Field></div><Button kind="main" className="!h-12 !px-7 !text-base" onClick={next}>Use {d.currency}</Button></div></>}
        {i >= 0 && d.role && <form onSubmit={(e) => { e.preventDefault(); answer(); }}><H note={ASK[d.role][i]![1]}><label htmlFor="answer">{ASK[d.role][i]![0]}</label></H>
          <input id="answer" key={i} autoFocus autoComplete="off" type={isDate ? "date" : "text"} max={isDate ? today() : undefined} value={d.n[i]} placeholder={isDate ? undefined : d.currency === "INR" ? "5 lakh" : "50K"} aria-invalid={!!err} aria-describedby="answer-note" onChange={(e) => { const n = [...d.n] as Draft["n"]; n[i] = e.currentTarget.value; put({ n }); }} className="num mt-8 h-16 w-full rounded-lg border border-edge bg-surface px-5 text-2xl font-semibold placeholder:font-normal placeholder:text-soft aria-invalid:border-bad" />
          <p id="answer-note" role="status" className={cx("mt-2 min-h-6 text-sm", err ? "text-bad" : "text-soft")}>{err ?? (read ? formatMoney(new D(read), d.currency, "full") : isDate ? "" : d.currency === "INR" ? "Type it your way: 60 lakh, 2.5 cr or 60,00,000" : "Type it your way: 450K, 1.2M or 450,000")}</p>
          <Button type="submit" kind="main" className="mt-5 !h-12 !px-7 !text-base">Next</Button></form>}
        {d.step === "result" && d.role && (() => { const r = results(build(d)); return <><p className="text-soft">Your first result</p><div className="card tile-orange mt-3 p-7"><h1 ref={title} tabIndex={-1} className="outline-none"><Num calc={r.main} className="display !text-5xl font-bold" /></h1><p className="mt-2 text-lg">{r.says}</p></div><div className="mt-4 grid gap-4 @xl:grid-cols-2">{r.more.map((c) => <div key={c.id} className="card p-5"><p className="text-sm text-soft">{c.label}</p><Num calc={c} className="mt-1 text-xl font-semibold" /></div>)}</div><p className="num mt-4 text-sm text-soft">{r.main.formula}: {r.main.working}</p><Button kind="main" className="mt-6 !h-12 self-start !px-7 !text-base" onClick={next}>Next</Button></>; })()}
        {d.step === "pay" && d.role && (() => { const inv = d.role === "investor", list = TAKES[inv ? "investor" : "money"]; return <><H note={inv ? "finxan can link a spreadsheet, so you don’t have to type every holding." : "Choose all that apply. finxan can fill in your revenue from some of these. It only reads, and can never move money."}>{inv ? "How do you keep track of your investments?" : "How do you take payments?"}</H><div className="mt-8 flex flex-wrap gap-3">{list.map(([id, name]) => <button key={id} type="button" aria-pressed={d.takes.includes(id)} onClick={() => put({ takes: d.takes.includes(id) ? d.takes.filter((x) => x !== id) : [...d.takes, id] })} className="flex h-12 items-center gap-2 rounded-full border border-edge bg-surface px-5 font-medium hover:bg-sunken aria-pressed:border-corange aria-pressed:bg-warn-wash">{d.takes.includes(id) && <Icon name="check" size={16} />}{name}</button>)}</div>{d.takes.includes("cashfree") && <p className="mt-4 text-sm text-soft">Cashfree isn&rsquo;t supported yet, because it doesn&rsquo;t document read-only access. You can enter those sales yourself.</p>}<div className="mt-8"><Button kind="main" className="!h-12 !px-7 !text-base" onClick={next}>{d.takes.length ? "Next" : "Skip"}</Button></div></>; })()}
        {d.step === "ai" && <><H note="finxan does every calculation. An AI explains the results and can prepare changes for you. Nothing is sent or changed until you agree.">Want an AI to explain your numbers?</H><div className="mt-8 grid gap-3 @xl:grid-cols-2">{AI.map(([id, name, text]) => <button key={id} type="button" className={cx(pick, "!flex-col !items-start !gap-1", id === "key" && "tile-orange !border-corange @xl:col-span-2")} onClick={() => done(id)}><span className="font-semibold">{name}</span><span className="text-sm text-soft">{text}</span></button>)}</div></>}
        {d.step !== "hello" && <div className="mt-8"><Button kind="ghost" icon="back" onClick={back}>Back</Button></div>}
      </div>
        {side && <Side d={d} />}</div>
    </main></FormulaProvider>
  );
}
