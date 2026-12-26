import { useSheetSync } from "./sheets";
import { Button, FormulaProvider, Icon, Logo, Notice, cx, type IconName } from "@finxan/ui";
import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from "react";
import { AiPanel } from "./AiPanel";
import { CurrencyDialog } from "./Currency";
import { AppProvider, ROLE_NAME, useApp, type Role } from "./model";
import { Search } from "./Search";
import { Connections } from "./pages/Connections";
import * as F from "./pages/Founder";
import * as I from "./pages/Investor";
import * as O from "./pages/Owner";
import { Scenarios } from "./pages/Scenarios";
import { Settings } from "./pages/Settings";
import { useUpdate } from "./updates";
import { onTalkKey } from "./voice";
import { Welcome } from "./Welcome";

const Reports = lazy(() => import("./pages/Reports").then((m) => ({ default: m.Reports })));
type Page = [id: string, label: string, icon: IconName, view: ComponentType<{ go: (p: string) => void }>];
const PAGES: Record<Role, Page[]> = {
  founder: [["overview", "Overview", "overview", F.Overview], ["scenarios", "Scenarios", "scenarios", Scenarios], ["funding", "Funding", "funding", F.Funding], ["hiring", "Hiring", "hiring", F.Hiring], ["ownership", "Ownership", "ownership", F.Ownership], ["reports", "Reports", "reports", Reports]],
  owner: [["overview", "Overview", "overview", O.Overview], ["scenarios", "Compare plans", "scenarios", Scenarios], ["cashflow", "Cash flow", "cashflow", O.CashFlow], ["profit", "Profit", "profit", O.Profit], ["loans", "Loans", "loans", O.Loans], ["pricing", "Pricing", "pricing", O.Pricing], ["reports", "Reports", "reports", Reports]],
  investor: [["overview", "Overview", "overview", I.Overview], ["holdings", "Holdings", "holdings", I.Holdings], ["scenarios", "Scenarios", "scenarios", Scenarios], ["exits", "Exits", "exits", I.Exits], ["reports", "Reports", "reports", Reports]],
};
const COMMON: Page[] = [["connections", "Connections", "connections", Connections], ["settings", "Settings", "settings", Settings]];

export const App = () => (
  <AppProvider loading={<div className="grid h-dvh place-items-center"><p className="flex items-center gap-3 text-soft"><Logo /> Opening your workspace</p></div>} welcome={(p) => <Welcome key={p.role ?? "new"} {...p} />}>
    <FormulaProvider><Shell /></FormulaProvider>
  </AppProvider>
);

function Shell() {
  const { all, ws, error, open, setup, toast, say } = useApp();
  const [page, setPage] = useState("overview");
  const [ai, setAi] = useState(false), [hold, setHold] = useState(false), [find, setFind] = useState(false), [menu, setMenu] = useState(false), [money, setMoney] = useState(false);
  const main = useRef<HTMLElement>(null);
  const upd = useUpdate();
  useSheetSync();
  const pages = [...PAGES[ws.role], ...COMMON];
  const current = pages.find((p) => p[0] === page) ?? pages[0]!;
  const View = current[3];
  const go = (p: string) => { setPage(p); setMenu(false); main.current?.scrollTo(0, 0); };
  /** From the bottom bar, which also closes the assistant so the page can be seen. */
  const jump = (p: string) => { setAi(false); go(p); };
  useEffect(() => onTalkKey((down) => { if (down) { setAi(true); setMenu(false); } setHold(down); }), []);
  useEffect(() => { if (!menu) return; const off = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); }; addEventListener("keydown", off); return () => removeEventListener("keydown", off); }, [menu]);
  useEffect(() => { setPage("overview"); }, [ws.id]);
  useEffect(() => {
    // Cmd or Ctrl with a number jumps to that page; with J it opens the AI panel.
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.key === "k") { e.preventDefault(); setFind(true); }
      if (e.key === "j") { e.preventDefault(); setAi((v) => !v); }
      const p = pages[+e.key - 1];
      if (p) { e.preventDefault(); go(p[0]); }
    };
    addEventListener("keydown", on); return () => removeEventListener("keydown", on);
  });
  const item = ([id, label, icon]: Page) => (
    <li key={id}><button type="button" onClick={() => (menu ? jump(id) : go(id))} aria-current={current[0] === id ? "page" : undefined}
      className={cx("flex w-full flex-col items-center gap-1.5 rounded-md border px-1 py-2.5 text-[13px] leading-tight max-md:flex-row max-md:gap-3 max-md:px-3 max-md:py-3 max-md:text-[15px] transition-colors", current[0] === id ? "border-edge bg-act-wash font-semibold text-ink" : "border-transparent text-soft hover:bg-sunken hover:text-ink")}>
      <Icon name={icon} size={20} />{label}</button></li>
  );
  const mine = all.find((w) => !w.isSample && w.role === ws.role);
  return (
    <div className="fixed inset-0 flex gap-3 overflow-hidden p-3 max-md:flex-col max-md:gap-2 max-md:p-2">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:p-3">Skip to content</a>
      {menu && <div className="fixed inset-0 z-40 bg-[rgb(8_14_20/.45)] md:hidden" onClick={() => setMenu(false)} />}
      <nav id="menu" aria-label="Main" className={cx("card flex w-[104px] shrink-0 flex-col gap-2 overflow-y-auto p-2 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:w-[min(290px,84vw)] max-md:rounded-none max-md:rounded-r-lg max-md:p-3", menu ? "max-md:slide" : "max-md:hidden")}>
        <div className="grid place-items-center py-3 max-md:flex max-md:justify-between max-md:px-1 max-md:py-1"><Logo size={38} /><button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="rounded-md p-2 text-soft hover:bg-sunken md:hidden"><Icon name="close" size={22} /></button></div>
        <ul className="space-y-1">{PAGES[ws.role].map(item)}</ul>
        <ul className="mt-auto space-y-1 border-t border-line pt-2">{COMMON.map(item)}</ul>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 max-md:gap-2">
        <header className="glass relative z-30 flex h-14 shrink-0 items-center gap-3 rounded-lg px-3 max-md:gap-1 max-md:px-2"><button type="button" aria-label="Open menu" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(true)} className="rounded-md p-2 hover:bg-sunken md:hidden"><Icon name="menu" size={22} /></button>
          <Switcher />
          <Button small className="shrink-0 max-md:!px-2" aria-label={`Currency: ${ws.currency}. Change currency`} onClick={() => setMoney(true)}>{ws.currency}<Icon name="chevron" size={14} /></Button>
          <button type="button" onClick={() => setFind(true)} className="mx-auto flex h-9 w-full max-w-md items-center gap-2.5 rounded-full border border-edge bg-surface px-4 text-sm text-soft hover:text-ink max-md:mr-0 max-md:w-9 max-md:shrink-0 max-md:justify-center max-md:px-0"><Icon name="search" size={16} /><span className="flex-1 text-left max-md:sr-only">Search or ask</span><kbd className="font-sans text-[13px] max-md:hidden">{/Mac/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}</kbd></button>
          {upd.available && <Button small kind="main" disabled={upd.busy} onClick={upd.install}>{upd.busy ? "Installing" : "Update available"}</Button>}
          <Button small icon="spark" className="max-md:hidden" aria-pressed={ai} onClick={() => setAi(!ai)}>Ask AI</Button>
        </header>
        <div className="relative flex min-h-0 flex-1 gap-3">
          <main id="main" ref={main} tabIndex={-1} className="@container relative min-w-0 flex-1 overflow-y-auto outline-none">
            <div className="mx-auto max-w-[1360px] space-y-4 px-1 pb-6">
              {upd.error && <Notice tone="bad">{upd.error}</Notice>}
              {error && <Notice tone="bad">{error}</Notice>}
              {ws.isSample && <Notice tone="warn" action={<Button small onClick={() => (mine ? open(mine.id) : setup(ws.role))}>{mine ? "Open my numbers" : "Start with my numbers"}</Button>}><strong>Sample data.</strong> These numbers are invented so you can try things out. Nothing here is real.</Notice>}
              <h1 className="sr-only">{current[1]}</h1>
              <Suspense fallback={<p className="py-10 text-soft">Loading</p>}><View key={ws.id + current[0]} go={go} /></Suspense>
            </div>
          </main>
          {ai && <AiPanel key={ws.id} hold={hold} onClose={() => setAi(false)} onConnect={() => { setAi(false); go("connections"); }} />}
        </div>
      </div>
      <nav aria-label="Quick" className="glass grid shrink-0 grid-cols-3 items-center rounded-lg px-2 pt-1 pb-1.5 md:hidden">{[COMMON[0]!, PAGES[ws.role][0]!].map(([id, label, icon], i) => <button key={id} type="button" onClick={() => jump(id)} aria-current={!ai && current[0] === id ? "page" : undefined} className={cx("flex flex-col items-center gap-0.5 rounded-md py-1.5 text-xs", i ? "order-1" : "order-3", !ai && current[0] === id ? "font-semibold text-act" : "text-soft")}><Icon name={icon} size={22} />{label}</button>)}
        <button type="button" aria-label="Ask AI" aria-expanded={ai} onClick={() => setAi(!ai)} className="orb isolate order-2 -mt-7 size-15 justify-self-center"><Icon name={ai ? "close" : "spark"} size={26} /></button></nav>
      {money && <CurrencyDialog onClose={() => setMoney(false)} />}
      {find && <Search pages={pages.map((p) => [p[0], p[1], p[2]])} go={go} ask={() => setAi(true)} onClose={() => setFind(false)} />}
      {toast && <div role="status" className="rise glass fixed bottom-6 left-1/2 max-md:bottom-24 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full py-2 pr-2 pl-5 text-sm"><span>{toast.text}</span>{toast.undo && <Button small icon="undo" onClick={() => { toast.undo!(); say(null); }}>Undo</Button>}</div>}
    </div>
  );
}

function Switcher() {
  const { all, ws, open, setup } = useApp();
  const [show, setShow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setShow(false); };
    addEventListener("pointerdown", off); addEventListener("keydown", off);
    return () => { removeEventListener("pointerdown", off); removeEventListener("keydown", off); };
  }, [show]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={show} aria-label={`Workspace: ${ws.name}. Switch workspace`} onClick={() => setShow(!show)} className="flex max-w-56 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left hover:bg-sunken">
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{ws.name}</span><span className="block text-[13px] leading-tight text-soft">{ROLE_NAME[ws.role]}</span></span><Icon name="chevron" size={16} className="text-soft" />
      </button>
      {show && <div className="rise absolute top-full left-0 z-30 mt-2 w-72 rounded-lg border border-line bg-raised p-1.5 shadow-2xl">
        <ul className="max-h-72 overflow-y-auto">{all.map((w) => <li key={w.id}><button type="button" onClick={() => { open(w.id); setShow(false); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-sunken"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{w.name}</span><span className="text-[13px] text-soft">{ROLE_NAME[w.role]}, {w.currency}{w.isSample ? ", sample" : ""}</span></span>{w.id === ws.id && <Icon name="check" size={16} />}</button></li>)}</ul>
        <button type="button" onClick={() => { setShow(false); setup(); }} className="mt-1 flex w-full items-center gap-2 border-t border-line px-2.5 pt-2.5 pb-1.5 text-sm font-medium"><Icon name="plus" size={16} />New workspace</button>
      </div>}
    </div>
  );
}
