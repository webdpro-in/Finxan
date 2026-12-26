import { Dialog, Icon, type IconName } from "@finxan/ui";
import { useState } from "react";
import { ROLE_NAME, useApp } from "./model";

/** Plain meanings, written once. They describe ideas only, so they never contain a result. */
const WORDS: [string, string][] = [
  ["Runway", "How many months your cash lasts if nothing changes."], ["Net burn", "How much more you spend than you earn in a month."], ["Pre-money valuation", "What the company is worth just before new money comes in."], ["Post-money valuation", "Pre-money value plus the new money."],
  ["Dilution", "How much your share of the company shrinks when new shares are made."], ["ESOP pool", "Shares set aside for employees."], ["MOIC", "Total value divided by what you put in. 3x means three times your money."], ["IRR", "The yearly growth rate that explains your result, taking time into account."],
  ["Monthly loan payment (EMI)", "The fixed amount you pay each month on a loan."], ["Break-even", "The number of sales where you stop losing money."], ["Profit margin", "How much of each sale you keep after all costs."], ["Safety level", "The lowest cash balance you’re comfortable with."],
];
export function Search({ pages, go, ask, onClose }: { pages: [string, string, IconName][]; go: (p: string) => void; ask: () => void; onClose: () => void }) {
  const { all, ws, open } = useApp(), [q, setQ] = useState(""), has = (s: string) => s.toLowerCase().includes(q.trim().toLowerCase());
  const words = WORDS.filter(([w, m]) => has(w) || (q.trim().length > 3 && has(m))).slice(0, q.trim() ? 6 : 3), list = pages.filter((p) => has(p[1])), others = all.filter((w) => w.id !== ws.id && has(w.name));
  const run = (f: () => void) => { onClose(); f(); };
  const row = "flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm hover:bg-sunken";
  return <Dialog title="Search" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); if (list[0]) run(() => go(list[0]![0])); }}><input autoFocus aria-label="Search pages, workspaces and money terms" placeholder="Runway, loans, IRR" className="field !h-12 !text-base" value={q} onChange={(e) => setQ(e.currentTarget.value)} /></form>
    <div className="mt-4 space-y-4">
      {list.length > 0 && <section><h3 className="mb-1 px-3 text-[13px] text-soft">Pages</h3>{list.map(([id, name, icon]) => <button key={id} type="button" className={row} onClick={() => run(() => go(id))}><Icon name={icon} />{name}</button>)}</section>}
      {others.length > 0 && <section><h3 className="mb-1 px-3 text-[13px] text-soft">Workspaces</h3>{others.map((w) => <button key={w.id} type="button" className={row} onClick={() => run(() => open(w.id))}><span className="flex-1">{w.name}</span><span className="text-soft">{ROLE_NAME[w.role]}</span></button>)}</section>}
      {words.length > 0 && <section><h3 className="mb-1 px-3 text-[13px] text-soft">What it means</h3><dl>{words.map(([w, m]) => <div key={w} className="px-3 py-2 text-sm"><dt className="font-semibold">{w}</dt><dd className="text-soft">{m}</dd></div>)}</dl></section>}
      {!list.length && !others.length && !words.length && <p className="px-3 text-sm text-soft">Nothing matches &ldquo;{q}&rdquo;.</p>}
      <button type="button" className={`${row} border-t border-line`} onClick={() => run(ask)}><Icon name="spark" />Ask an AI about my numbers</button></div></Dialog>;
}
