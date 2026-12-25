import { Button, Dialog, FormulaProvider, Icon, Logo, Notice, cx, type IconName } from "@finxan/ui";
import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from "react";
import { AiPanel } from "./AiPanel";
import { AppProvider, ROLE_NAME, createWorkspace, useApp, type Role } from "./model";
import { Connections } from "./pages/Connections";
import * as F from "./pages/Founder";
import * as I from "./pages/Investor";
import * as O from "./pages/Owner";
import { Scenarios } from "./pages/Scenarios";
import { Settings } from "./pages/Settings";
import { useUpdate } from "./updates";
import { NewWorkspace, Welcome } from "./Welcome";

const Reports = lazy(() => import("./pages/Reports").then((m) => ({ default: m.Reports })));
type Page = [id: string, label: string, icon: IconName, view: ComponentType<{ go: (p: string) => void }>];
const PAGES: Record<Role, Page[]> = {
  founder: [["overview", "Overview", "overview", F.Overview], ["scenarios", "Scenarios", "scenarios", Scenarios], ["funding", "Funding", "funding", F.Funding], ["hiring", "Hiring", "hiring", F.Hiring], ["ownership", "Ownership", "ownership", F.Ownership], ["reports", "Reports", "reports", Reports]],
  owner: [["overview", "Overview", "overview", O.Overview], ["scenarios", "Compare plans", "scenarios", Scenarios], ["cashflow", "Cash flow", "cashflow", O.CashFlow], ["profit", "Profit", "profit", O.Profit], ["loans", "Loans", "loans", O.Loans], ["pricing", "Pricing", "pricing", O.Pricing], ["reports", "Reports", "reports", Reports]],
  investor: [["overview", "Overview", "overview", I.Overview], ["holdings", "Holdings", "holdings", I.Holdings], ["scenarios", "Scenarios", "scenarios", Scenarios], ["exits", "Exits", "exits", I.Exits], ["reports", "Reports", "reports", Reports]],
};
const COMMON: Page[] = [["connections", "Connections", "connections", Connections], ["settings", "Settings", "settings", Settings]];

export const App = () => (
  <AppProvider loading={<div className="grid h-dvh place-items-center"><p className="flex items-center gap-3 text-soft"><Logo /> Opening your workspace</p></div>} welcome={(add) => <Welcome onCreate={add} />}>
    <FormulaProvider><Shell /></FormulaProvider>
  </AppProvider>
);

function Shell() {
  const { ws, error, add } = useApp();
  const [page, setPage] = useState("overview");
  const [ai, setAi] = useState(false);
  const main = useRef<HTMLElement>(null);
  const upd = useUpdate();
  const pages = [...PAGES[ws.role], ...COMMON];
  const current = pages.find((p) => p[0] === page) ?? pages[0]!;
  const View = current[3];
  const go = (p: string) => { setPage(p); main.current?.scrollTo(0, 0); };
  useEffect(() => { setPage("overview"); }, [ws.id]);
  useEffect(() => {
    // Cmd or Ctrl with a number jumps to that page; with J it opens the AI panel.
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.key === "j") { e.preventDefault(); setAi((v) => !v); }
      const p = pages[+e.key - 1];
      if (p) { e.preventDefault(); go(p[0]); }
    };
    addEventListener("keydown", on); return () => removeEventListener("keydown", on);
  });
  const item = ([id, label, icon]: Page) => (
    <li key={id}><button type="button" onClick={() => go(id)} aria-current={current[0] === id ? "page" : undefined} title={label}
      className={cx("relative flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm max-lg:justify-center", current[0] === id ? "bg-act-wash font-semibold" : "text-soft hover:bg-sunken hover:text-ink")}>
      {current[0] === id && <span className="slant absolute -left-1.5 h-5 w-1.5 rounded-[1px] bg-corange" />}<Icon name={icon} /><span className="max-lg:sr-only">{label}</span></button></li>
  );
  return (
    <div className="fixed inset-0 flex overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:p-3">Skip to content</a>
      <nav aria-label="Main" className="flex w-56 shrink-0 flex-col gap-3 border-r border-line bg-surface p-3 max-lg:w-16">
        <Switcher />
        <ul className="space-y-0.5">{PAGES[ws.role].map(item)}</ul>
        <ul className="mt-auto space-y-0.5 border-t border-line pt-3">{COMMON.map(item)}</ul>
      </nav>
      <main id="main" ref={main} tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto outline-none">
        <div className="mx-auto max-w-[1240px] space-y-5 px-7 py-6 max-sm:px-4">
          {upd.available && <Notice action={<Button small kind="main" disabled={upd.busy} onClick={upd.install}>{upd.busy ? "Installing" : "Update available"}</Button>}>Version {upd.available.version} is ready. {upd.available.notes && <details className="mt-1"><summary>What changed</summary><p className="mt-1 whitespace-pre-line text-soft">{upd.available.notes}</p></details>}{upd.error}</Notice>}
          {error && <Notice tone="bad">{error}</Notice>}
          {ws.isSample && <Notice tone="warn" action={<Button small onClick={() => { const w = createWorkspace(ws.role, ws.role === "investor" ? "My investments" : ws.role === "owner" ? "My business" : "My startup", ws.currency, false); add(w); }}>Start with my numbers</Button>}><strong>Sample data.</strong> These numbers are invented so you can try things out. Nothing here is real.</Notice>}
          <h1 className="sr-only">{current[1]}</h1>
          <Suspense fallback={<p className="py-10 text-soft">Loading</p>}><View key={ws.id + current[0]} go={go} /></Suspense>
        </div>
      </main>
      {ai ? <AiPanel key={ws.id} onClose={() => setAi(false)} onConnect={() => { setAi(false); go("connections"); }} /> : (
        <button type="button" onClick={() => setAi(true)} title="Explain with AI (Ctrl or Cmd + J)" className="flex w-11 shrink-0 flex-col items-center gap-3 border-l border-line bg-surface pt-5 text-soft hover:text-ink"><Icon name="spark" /><span className="text-[13px] [writing-mode:vertical-rl]">Explain with AI</span></button>
      )}
    </div>
  );
}

function Switcher() {
  const { all, ws, open, add } = useApp();
  const [show, setShow] = useState(false);
  const [creating, setCreating] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setShow(false); };
    addEventListener("pointerdown", off); addEventListener("keydown", off);
    return () => { removeEventListener("pointerdown", off); removeEventListener("keydown", off); };
  }, [show]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={show} aria-label={`Workspace: ${ws.name}. Switch workspace`} onClick={() => setShow(!show)} className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-sunken max-lg:justify-center">
        <Logo size={26} /><span className="min-w-0 flex-1 max-lg:hidden"><span className="block truncate text-sm font-semibold">{ws.name}</span><span className="block text-xs text-soft">{ROLE_NAME[ws.role]}</span></span><Icon name="chevron" size={16} className="text-soft max-lg:hidden" />
      </button>
      {show && <div className="rise absolute top-full left-0 z-30 mt-1 w-64 rounded-lg border border-line bg-raised p-1.5 shadow-xl">
        <ul className="max-h-72 overflow-y-auto">{all.map((w) => <li key={w.id}><button type="button" onClick={() => { open(w.id); setShow(false); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-sunken"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{w.name}</span><span className="text-xs text-soft">{ROLE_NAME[w.role]}, {w.currency}{w.isSample ? ", sample" : ""}</span></span>{w.id === ws.id && <Icon name="check" size={16} />}</button></li>)}</ul>
        <button type="button" onClick={() => { setCreating(true); setShow(false); }} className="mt-1 flex w-full items-center gap-2 border-t border-line px-2.5 pt-2.5 pb-1.5 text-sm font-medium"><Icon name="plus" size={16} />New workspace</button>
      </div>}
      {creating && <Dialog title="New workspace" onClose={() => setCreating(false)}><p className="mb-4 text-sm text-soft">Each workspace keeps its own data. Totals are never mixed between them.</p><NewWorkspace onCreate={(w) => { add(w); setCreating(false); }} /></Dialog>}
    </div>
  );
}
