import { formatDate, formatValue, type Calc, type Check, type Read } from "@finxan/engine";
import { Button, Icon, Num, Section, cx, type IconName } from "@finxan/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { today, useApp, type Todo, type Workspace } from "./model";
import { store } from "./platform";

/** The page opens with an answer in words, then the numbers behind it. */
export const Lead = ({ children, note, actions }: { children: ReactNode; note?: ReactNode; actions?: ReactNode }) => (
  <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-1 pb-1"><div className="min-w-0"><p className="max-w-[34ch] display text-[1.45rem] @2xl:text-[1.85rem] leading-[1.15] font-bold" aria-live="polite">{typeof children === "string" ? children.replace(/(\d) (lakh|cr|months?)\b/g, "$1\u00a0$2") : children}</p>{note && <p className="mt-2 max-w-[70ch] text-sm text-soft">{note}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</header>
);
export const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => {
  const { ws, update, say } = useApp();
  return <Button kind="ghost" small icon="trash" aria-label={label} title={label} onClick={() => { const before = ws; onClick(); say({ text: `${label.replace(/^(Remove|Delete)/, "Removed")}.`, undo: () => update(() => before) }); }} />;
};

const LOOK: [string, string][] = [["tile-orange", "text-warn"], ["tile-blue", "text-act"], ["tile-green", "text-good"], ["", "text-soft"]];
export interface Ask<P> { name: string; icon: IconName; change: Partial<P>; /** Shows another result on this card. */ show?: (p: P) => Calc }
/** Ready-made what-ifs. Each card already shows its result, one click tries it, and one click puts your own plan back. */
export function Questions<P extends object>({ plan, setPlan, asks, result }: { plan: P; setPlan: (p: P) => void; /** The cards for a plan. They follow your own plan, not the one being tried, so a card never changes under your finger. */ asks: (mine: P) => Ask<P>[]; /** The headline result for a plan. */ result: (p: P) => Calc }) {
  const mine = useRef<P | null>(null);
  const [on, setOn] = useState<string | null>(null), last = useRef<P | null>(null);
  useEffect(() => { if (on && last.current && plan !== last.current) { setOn(null); mine.current = null; } }, [plan, on]);
  const base = mine.current ?? plan;
  const back = () => { if (mine.current) setPlan(mine.current); mine.current = null; setOn(null); };
  const ask = (a: Ask<P>) => { if (on === a.name) return back(); mine.current ??= plan; const next = { ...mine.current, ...a.change }; last.current = next; setPlan(next); setOn(a.name); };
  return (
    <section aria-labelledby="whatif"><header className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2"><h2 id="whatif" className="text-[15px] font-semibold">What if&hellip;</h2>{on && <Button small icon="undo" onClick={back}>Back to my plan</Button>}</header>
      <div role="group" aria-label="Try a question" className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        {asks(base).map((a, i) => { const show = a.show ?? result, was = show(base), c = show({ ...base, ...a.change }), [tile, tint] = LOOK[i % 4]!; return <button key={a.name} type="button" aria-pressed={on === a.name} onClick={() => ask(a)} className={cx("card flex min-w-0 flex-col items-start p-4 text-left transition-transform hover:-translate-y-0.5 @2xl:p-5", tile, on === a.name && "outline-2 outline-act")}>
          <span className={cx("grid size-9 place-items-center rounded-full bg-surface", tint)}><Icon name={on === a.name ? "check" : a.icon} /></span>
          <span className="mt-3 text-sm leading-snug font-medium">{a.name}?</span>
          <span className="mt-auto pt-3"><span className="block text-[13px] text-soft">{was.label}</span><span className={cx("num display block font-bold", c.value.kind === "status" ? "text-base" : "text-xl")}>{formatValue(c.value)}</span><span className="block text-[13px] text-soft">{formatValue(was.value) === formatValue(c.value) ? "No change" : `Your plan: ${formatValue(was.value)}`}</span></span></button>; })}
      </div></section>
  );
}

/** Compares today's headline results with the ones you last saw, for this workspace only. */
export function SinceLast({ results }: { results: Calc[] }) {
  const { ws } = useApp(), key = `seen:${ws.id}`;
  const [old, setOld] = useState<{ date: string; values: Record<string, string> } | null>(null), [hide, setHide] = useState(false), ready = useRef(false);
  const now = Object.fromEntries(results.map((c) => [c.label, formatValue(c.value)])), text = JSON.stringify(now);
  useEffect(() => { store.setting(key).then((v) => { if (v) setOld(JSON.parse(v)); }).catch(() => {}).finally(() => { ready.current = true; }); }, [key]);
  useEffect(() => { const t = setTimeout(() => { if (ready.current) store.setSetting(key, JSON.stringify({ date: today(), values: JSON.parse(text) })).catch(() => {}); }, 1500); return () => clearTimeout(t); }, [key, text]);
  const changed = old && old.date !== today() ? Object.entries(now).filter(([k, v]) => old.values[k] && old.values[k] !== v) : [];
  if (!old || !changed.length || hide) return null;
  return <Section title={`What changed since ${formatDate(old.date)}`} action={<Button kind="ghost" small onClick={() => setHide(true)}>Hide</Button>}><ul className="flex flex-wrap gap-x-10 gap-y-3 text-sm">{changed.map(([k, v]) => <li key={k}><span className="block text-soft">{k}</span><span className="num"><span className="text-soft">{old.values[k]}</span> to <strong>{v}</strong></span></li>)}</ul></Section>;
}

const TODO: Record<Todo, [string, string]> = {
  stripe: ["Connect Stripe", "Fills in your revenue from real payments. It can only read."], razorpay: ["Import from Razorpay", "Fills in your revenue from a payments CSV."], holdings: ["Import your investments", "Add every holding at once from a spreadsheet."],
  sheet: ["Link your spreadsheet", "finxan reads your numbers from it and updates when you save."],
  claude: ["Add finxan to Claude", "Ask Claude about your numbers. No API key needed."], chatgpt: ["Ask ChatGPT", "Copy a private summary and paste it into a chat."], key: ["Add an AI key", "Ask questions and update your numbers inside finxan."], ollama: ["Set up Ollama", "Explanations from a model on this computer."],
};
/** What the person said yes to during setup and hasn't done yet. */
export function NextSteps({ go }: { go: (p: string) => void }) {
  const { ws, update } = useApp(), todo = ws.todo ?? [];
  if (!todo.length) return null;
  const drop = (t: Todo) => update((w) => ({ ...w, todo: todo.filter((x) => x !== t) }) as Workspace);
  return <Section title="Finish setting up"><ul className="grid gap-3 @3xl:grid-cols-2">{todo.map((t) => <li key={t} className="flex items-center gap-3 rounded-md border border-line bg-sunken p-3.5"><div className="min-w-0 flex-1 text-sm"><p className="font-semibold">{TODO[t][0]}</p><p className="text-soft">{TODO[t][1]}</p></div><Button small onClick={() => { drop(t); go("connections"); }}>Open</Button><button type="button" aria-label={`Skip: ${TODO[t][0]}`} onClick={() => drop(t)} className="rounded-md p-1.5 text-soft hover:text-ink"><Icon name="close" size={16} /></button></li>)}</ul></Section>;
}

/** Facts that change what the numbers mean. Each opens to its formula, and each leads to the page where it can be looked into. */
export function Checks({ items, go }: { items: Check[]; go: (p: string) => void }) {
  if (!items.length) return null;
  return <section aria-labelledby="checks"><h2 id="checks" className="mb-3 text-[15px] font-semibold">Worth knowing first</h2><ul className={cx("grid gap-3", items.length > 2 ? "@3xl:grid-cols-3" : items.length === 2 && "@3xl:grid-cols-2")}>{items.map((c) => <li key={c.id} className={cx("card flex gap-3.5 p-4", c.urgent && "!border-corange")}><span className={cx("grid size-9 shrink-0 place-items-center rounded-full", c.urgent ? "bg-warn-wash text-warn" : "bg-act-wash text-act")}><Icon name={c.urgent ? "warn" : "shield"} size={18} /></span><div className="flex min-w-0 flex-1 flex-col"><h3 className="text-sm font-semibold">{c.title}</h3><p className="mt-0.5 text-[13px] text-soft">{c.why}</p><div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2.5"><p className="text-[13px] text-soft">{c.calc.label}<Num calc={c.calc} className="display ml-2 !text-lg font-bold" /></p><Button small kind="ghost" className="-mr-2" onClick={() => go(c.page)}>Look closer</Button></div></div></li>)}</ul></section>;
}

/** The answer to "which one?", judged only against what the person said matters. */
export function Fit({ title, good, children, action }: { title: string; good: boolean; children: ReactNode; action?: ReactNode }) {
  return <div aria-live="polite" className={cx("card flex flex-col gap-2 !rounded-[18px] p-5", good ? "tile-green" : "tile-orange")}><p className="flex items-start gap-2.5 text-lg leading-snug font-semibold"><Icon name={good ? "check" : "warn"} className={cx("mt-0.5 shrink-0", good ? "text-good" : "text-warn")} />{title}</p><div className="space-y-1.5 text-sm">{children}</div>{action && <div className="mt-auto pt-2">{action}</div>}</div>;
}

const READ: Record<Read["tone"], [IconName, string, string]> = { good: ["check", "bg-good-wash text-good", "Good: "], watch: ["warn", "bg-warn-wash text-warn", "Watch: "], info: ["spark", "bg-act-wash text-act", ""] };
/** Says in plain words what the numbers on a page mean. Each number still opens to its formula. */
export function Meaning({ points, title = "What this means" }: { points: Read[]; title?: string }) {
  if (!points.length) return null;
  return <section aria-labelledby="means" className="card p-5"><h2 id="means" className="mb-3.5 text-[15px] font-semibold">{title}</h2><ul className={cx("grid gap-x-8 gap-y-4", points.length > 2 ? "@3xl:grid-cols-3" : points.length === 2 && "@3xl:grid-cols-2")}>{points.map((p) => { const [icon, tint, word] = READ[p.tone]; return <li key={p.id} className="flex gap-3"><span className={cx("grid size-8 shrink-0 place-items-center rounded-full", tint)}><Icon name={icon} size={16} /></span><p className="max-w-[52ch] pt-1 text-sm leading-relaxed">{word && <span className="sr-only">{word}</span>}{p.text.split(/(\{\d\}[.,:;]?)/).map((t, i) => { const n = /^\{(\d)\}(.?)$/.exec(t); return n ? <span key={i} className="whitespace-nowrap"><Num calc={p.calcs[+n[1]!]!} className="font-semibold" />{n[2]}</span> : t; })}</p></li>; })}</ul></section>;
}
