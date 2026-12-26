"use client";
import { D, formatMoney, formatMonth, formatValue, type Calc, type CashEvent, type CashMonth, type Currency } from "@finxan/engine";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Num, cx, Grid } from "./basics";

/* Number() appears here only to place marks on screen. Every label is formatted from the engine's decimal text. */

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, set] = useState(720);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => e && set(Math.max(280, e.contentRect.width))); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}
function ticks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0];
  const raw = max / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw)!;
  const out = [];
  for (let v = 0; v < max + step * 0.999; v += step) out.push(v);
  return out;
}
const tick = (v: number, c: Currency) => formatMoney(new D(v), c);

function Frame({ legend, table, children }: { legend: ReactNode; table: ReactNode; children: ReactNode }) {
  const [asTable, set] = useState(false);
  return <div><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-soft">{legend}</div><Button kind="ghost" small aria-pressed={asTable} onClick={() => set(!asTable)}>{asTable ? "Show chart" : "Show as table"}</Button></div>{asTable ? <div className="max-h-80 overflow-auto rounded-md border border-line" tabIndex={0}>{table}</div> : children}</div>;
}
const Key = ({ color, line, children }: { color: string; line?: boolean; children: ReactNode }) => <span className="inline-flex items-center gap-1.5"><span className={line ? "h-0.5 w-4" : "size-2.5 rounded-[2px]"} style={{ background: color }} />{children}</span>;
const Tip = ({ x, w, children }: { x: number; w: number; children: ReactNode }) => <div className="pointer-events-none absolute top-2 z-10 w-52 rounded-md border border-line bg-raised px-3 py-2 text-[13px] shadow-lg" style={x > w / 2 ? { right: w - x + 12 } : { left: x + 12 }}>{children}</div>;
const TipRow = ({ color, label, value }: { color?: string; label: string; value: string }) => <p className="flex items-center gap-1.5">{color && <span className="size-2 rounded-[2px]" style={{ background: color }} />}<span className="flex-1 text-soft">{label}</span><span className="num font-semibold">{value}</span></p>;

const EVENT_COLOR = { round: "var(--c-green)", hire: "var(--c-blue)" } as Record<string, string>;

/** Cash month by month for the plan, against today's pace. Lines stop where cash runs out. */
export function CashChart({ plan, base, events, currency, asOf, height = 270 }: { plan: CashMonth[]; base: CashMonth[]; events: CashEvent[]; currency: Currency; asOf: string; height?: number }) {
  const [ref, w] = useWidth(), gid = useId();
  const [at, setAt] = useState<number | null>(null);
  const pad = { l: 66, r: 16, t: 26, b: 26 };
  const n = plan.length;
  const cut = (rows: CashMonth[], evs: CashEvent[]) => {
    const pts = [{ x: 0, y: Number(rows[0]?.opening ?? 0) }];
    for (const r of rows) {
      // One-off money lands at the start of its month, so the line steps up there.
      const jump = evs.reduce((s, e) => (e.once && e.month === r.month ? s + Number(e.once.amount) : s), 0);
      if (jump) pts.push({ x: r.month - 1, y: pts[pts.length - 1]!.y + jump });
      const y = Number(r.closing), prev = pts[pts.length - 1]!;
      if (y <= 0) { pts.push({ x: prev.y > 0 ? prev.x + prev.y / (prev.y - y) : prev.x, y: 0 }); return { pts, out: true }; }
      pts.push({ x: r.month, y });
    }
    return { pts, out: false };
  };
  const a = cut(plan, events), b = cut(base, []);
  const ys = ticks(Math.max(...a.pts.map((p) => p.y), ...b.pts.map((p) => p.y)));
  const top = ys[ys.length - 1] || 1;
  const X = (m: number) => pad.l + (m / n) * (w - pad.l - pad.r);
  const Y = (v: number) => height - pad.b - (v / top) * (height - pad.t - pad.b);
  const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("");
  const marks = events.filter((e) => (e.kind === "round" || e.kind === "hire") && e.month <= n);
  const every = Math.ceil(n / Math.max(3, Math.floor((w - 80) / 74)));
  const row = at === null ? null : plan[at - 1], baseRow = at === null ? null : base[at - 1];
  const show = (r: CashMonth, rows: CashMonth[]) => { const out = rows.find((x) => !new D(x.closing).gt(0)); return out && r.month >= out.month ? "Run out" : formatMoney(new D(r.closing), currency); };
  if (!n) return <p className="py-10 text-sm text-soft">Add cash, revenue and expenses to see the forecast.</p>;
  return (
    <Frame legend={<><Key color="var(--c-orange)" line>With this plan</Key><Key color="var(--c-gray)" line>Today&rsquo;s pace</Key>{marks.some((m) => m.kind === "hire") && <Key color={EVENT_COLOR.hire!}>Hire starts</Key>}{marks.some((m) => m.kind === "round") && <Key color={EVENT_COLOR.round!}>Round closes</Key>}</>}
      table={<table className="grid-table"><thead><tr><th>Month ending</th><th className="r">With this plan</th><th className="r">Today&rsquo;s pace</th></tr></thead><tbody>{plan.map((r, i) => <tr key={r.month}><td>{formatMonth(r.end)}</td><td className="r">{show(r, plan)}</td><td className="r">{base[i] ? show(base[i]!, base) : ""}</td></tr>)}</tbody></table>}>
      <div ref={ref} className="relative" onPointerLeave={() => setAt(null)}>
        <svg width={w} height={height} role="img" tabIndex={0} aria-label="Cash forecast. Use the arrow keys to read each month, or choose Show as table." className="block max-w-full touch-pan-y rounded-md"
          onPointerMove={(e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; setAt(Math.min(n, Math.max(1, Math.round(((x - pad.l) / (w - pad.l - pad.r)) * n)))); }}
          onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); setAt((v) => Math.min(n, Math.max(1, (v ?? 0) + d))); } }} onBlur={() => setAt(null)}>
          <defs><linearGradient id={gid} x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="var(--c-orange)" stopOpacity=".08" /><stop offset="1" stopColor="var(--c-orange)" stopOpacity=".42" /></linearGradient></defs>
          {ys.map((v) => <g key={v}><line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={pad.l - 10} y={Y(v) + 4} textAnchor="end" className="num" fontSize="13" fill="var(--soft)">{tick(v, currency)}</text></g>)}
          {Array.from({ length: n + 1 }, (_, m) => m).filter((m) => m % every === 0 && (m === 0 || X(m) < w - 30)).map((m) => <text key={m} x={X(m)} y={height - 6} textAnchor={m ? "middle" : "start"} fontSize="13" fill="var(--soft)">{m ? formatMonth(plan[m - 1]!.end) : formatMonth(asOf)}</text>)}
          {marks.map((e, i) => { const x = X(e.month - 1); return <g key={i}><line x1={x} x2={x} y1={pad.t - 6} y2={Y(0)} stroke={EVENT_COLOR[e.kind]} strokeWidth="1" opacity=".55" /><path d={`M${x} ${pad.t - 18}h13l-4 5 4 5h-13z`} fill={EVENT_COLOR[e.kind]} /></g>; })}
          <path d={path(b.pts)} fill="none" stroke="var(--c-gray)" strokeWidth="2" strokeLinejoin="round" />
          <path d={`${path(a.pts)}L${X(a.pts[a.pts.length - 1]!.x)} ${Y(0)}L${X(0)} ${Y(0)}Z`} fill={`url(#${gid})`} />
          <path d={path(a.pts)} fill="none" stroke="var(--c-orange)" strokeWidth="2.5" strokeLinejoin="round" />
          {[[b, "var(--c-gray)"], [a, "var(--c-orange)"]].map(([s, c], i) => { const l = s as typeof a; const p = l.pts[l.pts.length - 1]!; return <circle key={i} cx={X(p.x)} cy={Y(p.y)} r="4.5" fill={c as string} stroke="var(--surface)" strokeWidth="2" />; })}
          {at !== null && <line x1={X(at)} x2={X(at)} y1={pad.t - 6} y2={Y(0)} stroke="var(--edge)" />}
        </svg>
        {row && at !== null && <Tip x={X(at)} w={w}><p className="mb-1 font-semibold">End of {formatMonth(row.end)}</p><TipRow color="var(--c-orange)" label="This plan" value={show(row, plan)} />{baseRow && <TipRow color="var(--c-gray)" label="Today's pace" value={show(baseRow, base)} />}{marks.filter((m) => m.month === at || (at === 1 && m.month === 1)).map((m, i) => <TipRow key={i} color={EVENT_COLOR[m.kind]} label={m.label} value={m.once ? `+${formatMoney(new D(m.once.amount), currency)}` : `−${formatMoney(new D(m.monthlyCost!.amount), currency)}/mo`} />)}</Tip>}
        <span className="sr-only" aria-live="polite">{row ? `${formatMonth(row.end)}: ${show(row, plan)}` : ""}</span>
      </div>
    </Frame>
  );
}

/** Money in beside money out for each month. */
export function FlowChart({ months, currency, height = 260 }: { months: CashMonth[]; currency: Currency; height?: number }) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const pad = { l: 66, r: 8, t: 10, b: 26 };
  if (!months.length) return <p className="py-10 text-sm text-soft">Add your price, sales and costs to see money in and out.</p>;
  const ys = ticks(Math.max(...months.flatMap((m) => [Number(m.moneyIn), Number(m.moneyOut)])));
  const top = ys[ys.length - 1] || 1, slot = (w - pad.l - pad.r) / months.length, bar = Math.min(20, (slot - 10) / 2);
  const Y = (v: number) => height - pad.b - (v / top) * (height - pad.t - pad.b);
  const col = (x: number, v: number, c: string) => { const h = Y(0) - Y(v), r = Math.min(4, h, bar / 2); return <path d={`M${x} ${Y(0)}V${Y(v) + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${Y(0)}Z`} fill={c} />; };
  const f = (v: string) => formatMoney(new D(v), currency);
  const row = at === null ? null : months[at];
  return (
    <Frame legend={<><Key color="var(--c-blue)">Money in</Key><Key color="var(--c-orange)">Money out</Key></>}
      table={<table className="grid-table"><thead><tr><th>Month from</th><th className="r">Money in</th><th className="r">Money out</th><th className="r">Cash at end</th></tr></thead><tbody>{months.map((m) => <tr key={m.month}><td>{formatMonth(m.start)}</td><td className="r">{f(m.moneyIn)}</td><td className="r">{f(m.moneyOut)}</td><td className="r">{f(m.closing)}</td></tr>)}</tbody></table>}>
      <div ref={ref} className="relative" onPointerLeave={() => setAt(null)}>
        <svg width={w} height={height} role="img" tabIndex={0} aria-label="Money in and money out by month. Use the arrow keys to read each month, or choose Show as table." className="block rounded-md"
          onPointerMove={(e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; setAt(Math.min(months.length - 1, Math.max(0, Math.floor((x - pad.l) / slot)))); }}
          onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); setAt((v) => Math.min(months.length - 1, Math.max(0, (v ?? -1) + d))); } }} onBlur={() => setAt(null)}>
          {ys.map((v) => <g key={v}><line x1={pad.l} x2={w - pad.r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={pad.l - 10} y={Y(v) + 4} textAnchor="end" fontSize="13" fill="var(--soft)">{tick(v, currency)}</text></g>)}
          {months.map((m, i) => { const x = pad.l + slot * i + (slot - bar * 2 - 2) / 2; return <g key={m.month} opacity={at === null || at === i ? 1 : 0.45}>{col(x, Number(m.moneyIn), "var(--c-blue)")}{col(x + bar + 2, Number(m.moneyOut), "var(--c-orange)")}{(slot > 52 || i % 2 === 0) && <text x={pad.l + slot * (i + 0.5)} y={height - 6} textAnchor="middle" fontSize="13" fill="var(--soft)">{formatMonth(m.start)}</text>}</g>; })}
        </svg>
        {row && at !== null && <Tip x={pad.l + slot * (at + 0.5)} w={w}><p className="mb-1 font-semibold">Month from {formatMonth(row.start)}</p><TipRow color="var(--c-blue)" label="Money in" value={f(row.moneyIn)} /><TipRow color="var(--c-orange)" label="Money out" value={f(row.moneyOut)} /><TipRow label="Cash at end" value={f(row.closing)} /></Tip>}
      </div>
    </Frame>
  );
}

/** Invested against value for each company. Realised value is a fact, estimated value is not, so they look different. */
export function ValueBars({ rows }: { rows: { id: string; name: string; invested: Calc; value: Calc; realised: boolean }[] }) {
  const size = (c: Calc) => (c.value.kind === "money" ? Number(c.value.amount) : 0);
  const max = Math.max(1, ...rows.flatMap((r) => [size(r.invested), size(r.value)]));
  const line = (c: Calc, color: string, striped?: boolean) => (
    <div className="flex items-center gap-2"><div className="h-4 rounded-r-[4px]" style={{ width: `calc((100% - 92px) * ${size(c) / max})`, minWidth: size(c) ? 3 : 0, background: striped ? `repeating-linear-gradient(135deg, ${color} 0 5px, color-mix(in srgb, ${color} 55%, var(--surface)) 5px 8px)` : color }} /><Num calc={c} className="num text-[13px]" /></div>
  );
  return (
    <div><div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-soft"><Key color="var(--c-gray)">Invested</Key><span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[2px]" style={{ background: "repeating-linear-gradient(135deg, var(--c-blue) 0 3px, color-mix(in srgb, var(--c-blue) 50%, var(--surface)) 3px 5px)" }} />Estimated value</span><Key color="var(--c-green)">Money received</Key></div>
      <ul className="space-y-5">{rows.map((r) => <li key={r.id} className="grid gap-x-4 gap-y-1 sm:grid-cols-[150px_1fr] sm:items-center"><span className="truncate text-sm font-medium">{r.name}</span><div className="space-y-1">{line(r.invested, "var(--c-gray)")}{line(r.value, r.realised ? "var(--c-green)" : "var(--c-blue)", !r.realised)}</div></li>)}</ul></div>
  );
}

export interface Slice { id: string; name: string; now: Calc | null; after: Calc | null; color: string }
/** Who owns what, before and after. The table beneath carries every figure. */
export function OwnershipBars({ slices, hasRound }: { slices: Slice[]; hasRound: boolean }) {
  const pct = (c: Calc | null) => (c?.value.kind === "percent" ? Number(c.value.value) : 0);
  const bar = (key: "now" | "after", label: string) => (
    <div className="grid grid-cols-[76px_1fr] items-center gap-3"><span className="text-[13px] text-soft">{label}</span><div className="flex h-9 gap-0.5" aria-hidden>{slices.filter((s) => pct(s[key]) > 0).map((s) => <div key={s.id} title={`${s.name}: ${formatValue(s[key]!.value)}`} className="flex min-w-0 items-center justify-center first:rounded-l-md last:rounded-r-md" style={{ flexGrow: pct(s[key]), flexBasis: 0, background: s.color }}>{s.id === "me" && pct(s[key]) > 12 && <span className="rounded-sm bg-surface/90 px-1.5 text-xs font-semibold text-ink">You</span>}</div>)}</div></div>
  );
  return (
    <div className="space-y-2">{bar("now", "Today")}{hasRound && bar("after", "After round")}
      <table className="grid-table mt-3"><thead><tr><th>Owner</th><th className="r">Today</th>{hasRound && <th className="r">After round</th>}</tr></thead><tbody>{slices.map((s) => <tr key={s.id}><td><span className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: s.color }} />{s.name}</span></td><td className="r">{s.now ? <Num calc={s.now} /> : "0%"}</td>{hasRound && <td className="r font-medium">{s.after ? <Num calc={s.after} /> : ""}</td>}</tr>)}</tbody></table></div>
  );
}

export interface Part { id: string; name: string; calc: Calc | null; color: string }
/** Shares of a whole. The list beside it names every slice, so colour is never the only clue. */
export function Donut({ parts, center, note, size = 200 }: { parts: Part[]; center: ReactNode; note?: ReactNode; size?: number }) {
  const amount = (c: Calc | null) => (c?.value.kind === "percent" ? Number(c.value.value) : c?.value.kind === "money" ? Number(c.value.amount) : 0);
  const total = parts.reduce((s, p) => s + Math.max(0, amount(p.calc)), 0) || 1, R = 41, C = 2 * Math.PI * R;
  let at = 0;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
      <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}><svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden><circle cx="50" cy="50" r={R} fill="none" stroke="var(--track)" strokeWidth="13" />
        {parts.map((p) => { const share = Math.max(0, amount(p.calc)) / total, from = at; at += share; return share > 0 && <circle key={p.id} className="grow" cx="50" cy="50" r={R} fill="none" stroke={p.color} strokeWidth="13" strokeDasharray={`${Math.max(0.4, share * C - (share < 1 ? 1.2 : 0))} ${C}`} strokeDashoffset={-from * C} />; })}</svg>
        <div className="absolute inset-0 grid place-content-center text-center">{center}</div></div>
      <ul className="min-w-44 flex-1 space-y-1 text-sm">{parts.filter((p) => p.calc).map((p) => <li key={p.id} className="flex items-center gap-2.5 py-1"><span className="size-3 shrink-0 rounded-full" style={{ background: p.color }} /><span className="min-w-0 flex-1 truncate">{p.name}</span><Num calc={p.calc!} className="num font-semibold" /></li>)}{note && <li className="pt-2 text-[13px] text-soft">{note}</li>}</ul>
    </div>
  );
}

/** A small bar chart for one series. Hover or focus a bar to read it. */
export function MiniBars({ rows, color, label }: { rows: { name: string; size: number; text: string }[]; color: string; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => r.size)), on = at === null ? rows[rows.length - 1] : rows[at];
  return (
    <figure><figcaption className="mb-3 flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{label}</span><span className="num text-[13px] text-soft">{on ? `${on.name}: ${on.text}` : ""}</span></figcaption>
      <div className="flex h-32 items-end gap-1.5" onPointerLeave={() => setAt(null)}>{rows.map((r, i) => <button type="button" key={r.name} aria-label={`${r.name}: ${r.text}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="flex h-full min-w-0 flex-1 items-end rounded-sm bg-track"><span className="grow block w-full rounded-sm" style={{ height: `${Math.max(1.5, (r.size / max) * 100)}%`, background: color, opacity: at === null || at === i ? 1 : 0.5 }} /></button>)}</div></figure>
  );
}

/** One labelled bar per row. A result with no end, such as cash that never runs out, fills its bar. */
export function RowBars({ rows, color }: { rows: { id: string; name: string; calc: Calc }[]; color: string }) {
  const size = (c: Calc) => { const v = c.value; return v.kind === "money" ? Math.max(0, Number(v.amount)) : "value" in v && v.kind !== "date" ? Math.max(0, Number(v.value)) : null; };
  const max = Math.max(1e-9, ...rows.map((r) => size(r.calc) ?? 0));
  return <ul className="space-y-4">{rows.map((r) => { const n = size(r.calc), pct = n === null ? (r.calc.value.kind === "status" && r.calc.value.code !== "missing" ? 100 : 0) : (n / max) * (rows.some((x) => size(x.calc) === null) ? 85 : 100); return <li key={r.id}><div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate">{r.name}</span><Num calc={r.calc} className="shrink-0 font-semibold" /></div><div className="h-3 overflow-hidden rounded-full bg-track"><div className="grow h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></div></li>; })}</ul>;
}

export interface CompareColumn { id: string; name: string; note?: ReactNode; results: Calc[] }
/** Up to three choices side by side. It shows differences and never picks a winner. */
export function Compare({ columns, rows }: { columns: CompareColumn[]; rows: string[] }) {
  const cols = useMemo(() => columns.slice(0, 3), [columns]);
  return (
    <Grid min={520} className="table-fixed"><thead><tr><th className="w-[30%]"><span className="sr-only">Result</span></th>{cols.map((c) => <th key={c.id} className="!text-sm !text-ink"><span className="block truncate font-semibold">{c.name}</span>{c.note && <span className="font-normal text-soft">{c.note}</span>}</th>)}</tr></thead>
      <tbody>{rows.map((label, i) => <tr key={label}><td className="text-soft">{label}</td>{cols.map((c) => <td key={c.id} className={cx("num", i === 0 && "text-lg font-semibold")}>{c.results[i] && <Num calc={c.results[i]!} />}</td>)}</tr>)}</tbody></Grid>
  );
}
