"use client";
import { COMMON_CURRENCIES, CURRENCIES, currencyName, formatValue, parseAmount, formatMoney, D, type Calc, type Currency, type MoneyInput, type NumInput, type Source } from "@finxan/engine";
import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** The mark in three pieces. Every gap is 30 units and every slope is shared, so it stays clear at 16px. */
export const LOGO = { box: "80 78 363 363", pieces: [["#ee872a", "M164 83H431L407 172H92Z"], ["#2b90c6", "M92 202H249L92 396Z"], ["#6eb147", "M260 236H389L365 325H254V414L236 436H98Z"]] } as const;
export const Logo = ({ size = 24, className }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox={LOGO.box} role="img" aria-label="finxan" className={cx("shrink-0", className)}>{LOGO.pieces.map(([fill, d]) => <path key={fill} fill={fill} d={d} />)}</svg>
);

const PATHS = {
  overview: "M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z", scenarios: "M5 6h9M5 12h14M5 18h6M17 4v4M14 16v4", funding: "M12 4v16M7 9l5-5 5 5M5 20h14", hiring: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M18 8v6M15 11h6",
  ownership: "M12 4a8 8 0 1 0 8 8h-8zM15 3.6A8 8 0 0 1 20.4 9H15z", reports: "M6 3h8l4 4v14H6zM9 12h6M9 16h6", connections: "M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0zM12 17v4", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6",
  cashflow: "M4 8h13l-3-3M20 16H7l3 3", profit: "M4 20V10M10 20V4M16 20v-7M22 20H2", loans: "M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18", pricing: "M4 4h8l8 8-8 8-8-8zM8 8h.01", holdings: "M4 8h16v12H4zM9 8V5h6v3M4 13h16", exits: "M14 4h6v16h-6M4 12h11M11 8l4 4-4 4",
  shield: "M12 3l7 3v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6zM9 12l2.2 2.2L15.2 10", search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-4.5-4.5", back: "M19 12H5M11 6l-6 6 6 6", next: "M5 12h14M13 6l6 6-6 6", copy: "M9 9h11v11H9zM15 9V4H4v11h5", card: "M3 6h18v12H3zM3 10h18M7 15h4", undo: "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6", people: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5M16 11.5a2.5 2.5 0 1 0 0-5M17 14.2c2.6.3 4.5 2.1 4.5 4.8", shop: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5",
  close: "M6 6l12 12M18 6L6 18", plus: "M12 5v14M5 12h14", menu: "M4 7h16M4 12h16M4 17h10", mic: "M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11v1a6 6 0 0 0 12 0v-1M12 18v3", stop: "M7 7h10v10H7z", sound: "M4 10v4h3l5 4V6L7 10zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11", send: "M12 19V6M6 11l6-6 6 6", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", check: "M5 13l4 4L19 7", chevron: "M7 10l5 5 5-5", spark: "M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5", moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z", edit: "M4 20h4L19 9l-4-4L4 16z", warn: "M12 4l9 16H3zM12 10v4M12 17h.01",
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cx("shrink-0", className)}><path d={PATHS[name]} /></svg>
);

export function Button({ kind = "quiet", icon, small, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "main" | "quiet" | "ghost" | "danger"; icon?: IconName; small?: boolean }) {
  return (
    <button type="button" {...rest} className={cx("inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-50", small ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
      kind === "main" && "bg-cta text-on-cta hover:bg-cta-hover", kind === "quiet" && "border border-edge bg-surface hover:bg-sunken", kind === "ghost" && "text-soft hover:bg-sunken hover:text-ink", kind === "danger" && "border border-bad text-bad hover:bg-bad-wash", className)}>
      {icon && <Icon name={icon} size={16} />}{children}
    </button>
  );
}

export const Section = ({ title, note, action, children, className }: { title?: string; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cx("card min-w-0", className)}>
    {(title || action) && (
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-4">
        <div className="min-w-0">{title && <h2 className="text-[15px] font-semibold">{title}</h2>}{note && <p className="mt-0.5 max-w-[65ch] text-[13px] text-soft">{note}</p>}</div>{action && <div className="-my-1 -mr-1">{action}</div>}
      </header>
    )}
    <div className="px-5 pt-3 pb-5">{children}</div>
  </section>
);

export const Notice = ({ tone = "info", children, action }: { tone?: "info" | "warn" | "bad" | "good"; children: ReactNode; action?: ReactNode }) => (
  <div role={tone === "bad" ? "alert" : "status"} className={cx("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-3.5 py-2.5 text-sm", { info: "bg-act-wash", warn: "bg-warn-wash", bad: "bg-bad-wash", good: "bg-good-wash" }[tone])}>
    {tone !== "info" && <Icon name={tone === "good" ? "check" : "warn"} size={16} className={{ warn: "text-warn", bad: "text-bad", good: "text-good" }[tone]} />}
    <div className="min-w-[min(13rem,80%)] flex-1">{children}</div>{action && <div className="-my-1 -mr-1 max-sm:my-0">{action}</div>}
  </div>
);

export const Empty = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-start gap-1 rounded-md border border-dashed border-edge px-5 py-6"><p className="font-semibold">{title}</p><p className="max-w-[60ch] text-sm text-soft">{children}</p>{action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}</div>
);

const SOURCE: Record<Source, [string, string]> = {
  connected: ["Connected", "text-act"], imported: ["Imported", "text-act"], entered: ["Entered", "text-ink"], assumed: ["Assumed", "text-warn"], calculated: ["Calculated", "text-soft"],
};
export const SourceTag = ({ source }: { source: Source }) => <span className={cx("text-[13px] font-medium", SOURCE[source][1])}>{SOURCE[source][0]}</span>;

/* ---- Dialog ---- */
export function Dialog({ title, onClose, children, side, wide }: { title: string; onClose: () => void; children: ReactNode; side?: boolean; wide?: boolean }) {
  const el = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = el.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={el} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === el.current) onClose(); }}
      className={cx("rise bg-raised p-0 text-ink shadow-2xl", side ? "m-0 ml-auto h-dvh max-h-none w-[min(440px,100vw)] border-l border-line" : cx("m-auto max-h-[88dvh] rounded-lg border border-line", wide ? "w-[min(860px,94vw)]" : "w-[min(560px,94vw)]"))}>
      <div className={cx("flex flex-col", side && "min-h-full")}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-raised px-5 py-3.5"><h2 id={id} className="font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 rounded-md p-1.5 text-soft hover:bg-sunken hover:text-ink"><Icon name="close" /></button></header>
        <div className="px-5 py-5">{children}</div>
      </div>
    </dialog>
  );
}

/* ---- Show formula ---- */
const FormulaCtx = createContext<(c: Calc) => void>(() => {});
export function FormulaProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Calc | null>(null);
  return <FormulaCtx.Provider value={setOpen}>{children}{open && <FormulaPanel calc={open} onClose={() => setOpen(null)} />}</FormulaCtx.Provider>;
}
export const useFormula = () => useContext(FormulaCtx);

function FormulaPanel({ calc: c, onClose }: { calc: Calc; onClose: () => void }) {
  const full = c.value.kind === "money" ? formatValue(c.value, "full") : null;
  return (
    <Dialog title={c.label} onClose={onClose} side>
      <p className="text-3xl font-semibold tracking-tight">{formatValue(c.value)}</p>
      {full && full !== formatValue(c.value) && <p className="num mt-1 text-sm text-soft">{full}</p>}
      {c.formula && <><h3 className="mt-6 text-[13px] font-semibold">Formula</h3><p className="mt-1.5 text-sm">{c.formula}</p></>}
      <h3 className="mt-5 text-[13px] font-semibold">With your numbers</h3>
      <p className="num mt-1.5 rounded-md bg-sunken px-3 py-2.5 text-sm break-words">{c.working}</p>
      {c.inputs.length > 0 && <><h3 className="mt-5 text-[13px] font-semibold">Inputs</h3>
        <ul className="mt-1 divide-y divide-line">{c.inputs.map((i, n) => <li key={n} className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 py-2 text-sm"><span>{i.label}</span><span className="num text-right font-medium">{formatValue(i.value)}</span><SourceTag source={i.source} /></li>)}</ul></>}
      {c.assumptions.length > 0 && <><h3 className="mt-5 text-[13px] font-semibold">What this assumes</h3><ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-sm marker:text-soft">{c.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></>}
    </Dialog>
  );
}

/** Any engine number inline. The dotted underline opens its formula. */
export function Num({ calc: c, className, full }: { calc: Calc; className?: string; full?: boolean }) {
  const show = useFormula();
  const bad = c.value.kind === "status" && (c.value.code === "missing" || c.value.code === "invalid");
  return (
    <button type="button" onClick={() => show(c)} title="Show formula" aria-label={`${c.label}: ${formatValue(c.value)}. Show formula`}
      className={cx("rounded-sm text-left underline decoration-edge decoration-dotted decoration-1 underline-offset-4 hover:decoration-act hover:decoration-solid", bad && "text-sm font-normal text-soft", className)}>{formatValue(c.value, full ? "full" : "short")}</button>
  );
}

/** Headline figure: the plan's value, with today's value beneath when it differs. */
export function Figure({ calc: c, label, before, big, note }: { calc: Calc; label?: string; before?: Calc; big?: boolean; note?: ReactNode }) {
  const status = c.value.kind === "status";
  const same = !before || formatValue(before.value) === formatValue(c.value);
  return (
    <div className="flex min-w-0 flex-col px-4 py-4 lg:px-5">
      <p className="text-[13px] text-soft">{label ?? c.label}</p>
      <Num calc={c} className={cx("mt-1 self-start font-semibold tracking-tight", status ? "text-lg leading-7" : big ? "text-[2rem] leading-9" : "text-2xl leading-8")} />
      <p className="mt-1 min-h-5 text-[13px] text-soft">{!same && before ? <>Today: <Num calc={before} className="!text-[13px]" /></> : note}</p>
    </div>
  );
}
export const Strip = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(144px,1fr))] card overflow-hidden [&>*]:-mt-px [&>*]:-ml-px [&>*]:border-t [&>*]:border-l [&>*]:border-line">{children}</div>;

/** One result on its own card, with a plain sentence saying what it means. */
export function Tile({ calc: c, label, before, means, tone, className, big }: { calc: Calc; label?: string; before?: Calc; means?: ReactNode; tone?: "orange" | "blue" | "green"; className?: string; big?: boolean }) {
  const status = c.value.kind === "status", same = !before || formatValue(before.value) === formatValue(c.value);
  return (
    <div className={cx("card @container flex min-w-0 flex-col p-5", tone && `tile-${tone}`, className)}>
      <p className="text-sm font-medium">{label ?? c.label}</p>
      <Num calc={label ? { ...c, label } : c} className={cx("display mt-2 self-start font-bold", status ? "!text-xl leading-7" : big ? "text-[clamp(1.25rem,15cqi,2.5rem)] leading-11" : "text-[1.75rem] leading-9")} />
      {!same && before && <p className="mt-1 text-[13px] text-soft">Today: <Num calc={before} className="!text-[13px]" /></p>}
      {means && <p className="mt-auto pt-3 text-[13px] text-soft">{means}</p>}
    </div>
  );
}

/** A table that becomes one card per row when there's little room. Each cell then carries its own heading. */
export function Grid({ children, min, className }: { children: ReactNode; min: number; className?: string }) {
  const el = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const t = el.current!, heads = [...t.querySelectorAll("thead th")].map((h) => (h.querySelector("span") ?? h).textContent ?? "");
    t.querySelectorAll("tr").forEach((r) => r.setAttribute("role", "row"));
    t.querySelectorAll("th").forEach((h) => h.setAttribute("role", h.closest("thead") ? "columnheader" : "rowheader"));
    t.querySelectorAll<HTMLTableCellElement>("tbody td").forEach((c) => { c.setAttribute("role", "cell"); c.dataset.label = heads[c.cellIndex] ?? ""; });
  });
  return <div className="cards"><div className="overflow-x-auto"><table ref={el} role="table" className={cx("grid-table", className)} style={{ ["--min" as string]: `${min}px` }}>{children}</table></div></div>;
}

/* ---- Inputs ---- */
export function Field({ label, hint, error, source, children }: { label: string; hint?: ReactNode; error?: string | null; source?: Source; children: (p: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2"><label htmlFor={id} className="text-[13px] font-medium">{label}</label>{source && <SourceTag source={source} />}</div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": hint || error ? `${id}-h` : undefined })}
      {(error || hint) && <p id={`${id}-h`} className={cx("mt-1 text-[13px]", error ? "text-bad" : "text-soft")}>{error ?? hint}</p>}
    </div>
  );
}

const plain = (amount: string, currency: Currency) => (/^-?\d+(\.\d+)?$/.test(amount) ? formatMoney(new D(amount), currency, "full") : amount);

/** Text box that understands "60 lakh", "2.5 cr" and "1.2M". */
function useAmount(amount: string, currency: Currency, commit: (v: string) => void, blank = true) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return {
    error,
    props: {
      type: "text", inputMode: "text" as const, autoComplete: "off", value: draft ?? plain(amount, currency),
      onFocus: (e: { currentTarget: HTMLInputElement }) => { setDraft(plain(amount, currency)); const t = e.currentTarget; requestAnimationFrame(() => { if (document.activeElement === t) t.select(); }); /* select() would steal focus back after a fast Tab */ },
      onChange: (e: { currentTarget: HTMLInputElement }) => { setDraft(e.currentTarget.value); setError(null); },
      onKeyDown: (e: { key: string; currentTarget: HTMLInputElement }) => { if (e.key === "Enter") e.currentTarget.blur(); },
      onBlur: () => {
        if (draft === null) return;
        const v = draft.trim() === "" && blank ? "" : parseAmount(draft);
        if (v === null) return setError(currency === "INR" ? "Try a number like 5 lakh or 5,00,000" : "Try a number like 50K or 50,000");
        if (v !== amount) commit(v);
        setDraft(null); setError(null);
      },
    },
  };
}
export function MoneyField({ label, value, onChange, hint, showSource = true }: { label: string; value: MoneyInput; onChange: (v: MoneyInput) => void; hint?: ReactNode; showSource?: boolean }) {
  const a = useAmount(value.amount, value.currency, (amount) => onChange({ ...value, amount, source: "entered" }));
  return <Field label={label} hint={hint} error={a.error} source={showSource && value.amount ? value.source : undefined}>{(p) => <input {...p} {...a.props} className="field num" />}</Field>;
}
export function MoneyCell({ label, value, onChange }: { label: string; value: MoneyInput; onChange: (v: MoneyInput) => void }) {
  const a = useAmount(value.amount, value.currency, (amount) => onChange({ ...value, amount, source: "entered" }));
  return <input aria-label={label} aria-invalid={!!a.error} title={a.error ?? undefined} {...a.props} className="field num min-w-28 text-right" />;
}
export function NumField({ label, value, onChange, suffix, hint, min, max, step = "any", showSource }: { label: string; value: NumInput; onChange: (v: NumInput) => void; suffix?: string; hint?: ReactNode; min?: number; max?: number; step?: number | "any"; showSource?: boolean }) {
  return <Field label={suffix ? `${label} (${suffix})` : label} hint={hint} source={showSource ? value.source : undefined}>{(p) => <input {...p} type="number" min={min} max={max} step={step} value={value.value} onChange={(e) => onChange({ value: e.currentTarget.value, source: "entered" })} className="field num" />}</Field>;
}
export const TextField = ({ label, value, onChange, hint, error, ...rest }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string | null; type?: string; placeholder?: string; maxLength?: number; autoComplete?: string }) => (
  <Field label={label} hint={hint} error={error}>{(p) => <input {...p} {...rest} value={value} onChange={(e) => onChange(e.currentTarget.value)} className="field" />}</Field>
);

export function Slider({ label, value, onChange, min, max, step, format, exact, currency, hint }: { label: string; value: string; onChange: (v: string) => void; min: number; max: number; step: number; format: (v: string) => string; exact?: boolean; currency?: Currency; hint?: ReactNode }) {
  const id = useId();
  const n = Number(value) || 0; // position on the track only
  const place = (v: number) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
  const zero = place(Math.max(min, 0)), pos = place(n); // ranges that go below zero fill from zero
  const a = useAmount(value, currency ?? "USD", onChange, false);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm">{label}</label>
        {exact ? <input aria-label={`${label}, exact amount`} aria-invalid={!!a.error} {...a.props} value={a.props.value === plain(value, currency ?? "USD") ? format(value) : a.props.value} className="num h-7 w-32 rounded-sm border border-transparent bg-transparent px-1.5 text-right text-sm font-semibold hover:border-edge focus:border-edge focus:bg-surface aria-invalid:border-bad" /> : <output htmlFor={id} className="num text-sm font-semibold">{format(value)}</output>}
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, n))} aria-valuetext={format(value)} onChange={(e) => onChange(e.currentTarget.value)} className="slider" style={{ ["--from" as string]: `${Math.min(zero, pos)}%`, ["--fill" as string]: `${Math.max(zero, pos)}%` }} />
      {(a.error || hint) && <p className={cx("text-[13px]", a.error ? "text-bad" : "text-soft")}>{a.error ?? hint}</p>}
    </div>
  );
}

/** Every currency, the common ones first. */
export const CurrencyOptions = () => <><optgroup label="Common">{COMMON_CURRENCIES.map((c) => <option key={c} value={c}>{c}, {currencyName(c)}</option>)}</optgroup><optgroup label="All others">{CURRENCIES.filter((c) => !COMMON_CURRENCIES.includes(c)).map((c) => <option key={c} value={c}>{c}, {currencyName(c)}</option>)}</optgroup></>;

export function Choice<T extends string>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; hideLabel?: boolean }) {
  const name = useId();
  return (
    <fieldset className="min-w-0"><legend className={hideLabel ? "sr-only" : "mb-1 text-[13px] font-medium"}>{label}</legend>
      <div className="inline-flex flex-wrap rounded-md border border-edge bg-surface p-1">{options.map(([v, text]) => (
        <label key={v} className="rounded-[7px] px-3 py-1.5 text-[13px] font-medium text-soft has-checked:bg-cta has-checked:text-on-cta has-focus-visible:outline-2 has-focus-visible:outline-act"><input type="radio" className="sr-only" name={name} checked={v === value} onChange={() => onChange(v)} />{text}</label>
      ))}</div>
    </fieldset>
  );
}
