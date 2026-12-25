import { NO_CHANGE, sampleFounder, sampleFounderPlan, sampleHoldings, sampleInvestorPlan, sampleOwner, sampleOwnerPlan, toISO, type Currency, type FounderData, type FounderScenario, type Holding, type InvestorScenario, type MoneyInput, type OwnerData, type OwnerScenario } from "@finxan/engine";
import type { RoleData } from "@finxan/connect";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { store } from "./platform";

export type Role = "founder" | "owner" | "investor";
export interface Saved<P> { id: string; name: string; plan: P }
interface Base { id: string; name: string; currency: Currency; isSample: boolean }
export type FounderWS = Base & { role: "founder"; data: FounderData; plan: FounderScenario; scenarios: Saved<FounderScenario>[]; options: Saved<FounderScenario>[] };
export type OwnerWS = Base & { role: "owner"; data: OwnerData; plan: OwnerScenario; scenarios: Saved<OwnerScenario>[] };
export type InvestorWS = Base & { role: "investor"; data: { asOf: string; holdings: Holding[] }; plan: InvestorScenario; scenarios: Saved<InvestorScenario>[] };
export type Workspace = FounderWS | OwnerWS | InvestorWS;

export const ROLE_NAME: Record<Role, string> = { founder: "Founder", owner: "Business owner", investor: "Investor" };
export const newId = () => crypto.randomUUID();
export const today = () => { const d = new Date(); return toISO(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
export const roleData = (w: Workspace): RoleData => ({ role: w.role, currency: w.currency, data: w.data, plan: w.plan }) as RoleData;

/** A blank workspace has blank inputs, not zeros: finxan asks for numbers and never guesses them. */
export function createWorkspace(role: Role, name: string, currency: Currency, isSample: boolean): Workspace {
  const base = { id: newId(), name, currency, isSample }, asOf = today();
  const m = (amount = ""): MoneyInput => ({ amount, currency, source: "entered" });
  const inr = currency === "INR";
  if (role === "founder") {
    const plan: FounderScenario = isSample ? sampleFounderPlan : { ...sampleFounderPlan, growthPct: "0", raise: "0", poolPct: "0", preMoney: inr ? "80000000" : "8000000", hireCost: inr ? "100000" : "8000", exitValue: inr ? "1000000000" : "100000000" };
    const opt = (n: string, o: Partial<FounderScenario>): Saved<FounderScenario> => ({ id: newId(), name: n, plan: { ...plan, ...o } });
    return {
      ...base, role, plan, data: isSample ? sampleFounder(asOf) : { asOf, cash: m(), revenue: m(), expenses: m(), hires: [], holders: [{ id: newId(), name: "You", kind: "founder", me: true, pct: { value: "100", source: "assumed" } }] },
      scenarios: isSample ? [opt("Raise 2 crore", {}), opt("Don’t raise", { raise: "0", poolPct: "5" }), opt("Raise and grow faster", { growthPct: "10", extraHires: "2" })] : [],
      options: isSample ? [opt("Smaller round", { raise: "10000000", preMoney: "70000000", poolPct: "8" }), opt("Middle round", {}), opt("Larger round", { raise: "35000000", preMoney: "100000000", poolPct: "12" })] : [],
    };
  }
  if (role === "owner") {
    const opt = (n: string, o: Partial<OwnerScenario>): Saved<OwnerScenario> => ({ id: newId(), name: n, plan: { ...NO_CHANGE, ...o } });
    return {
      ...base, role, plan: isSample ? sampleOwnerPlan : NO_CHANGE,
      data: isSample ? sampleOwner(asOf) : { asOf, cash: m(), price: m(), units: { value: "", source: "entered" }, unitCost: m(), fixedCosts: m(), safety: m("0"), loans: [], receivables: [], payables: [] },
      scenarios: isSample ? [opt("Buy the oven with cash", { purchase: "500000" }), opt("Buy it with a loan", { purchase: "500000", newLoan: "500000" }), opt("Raise prices 5%", { pricePct: "5", volumePct: "-3" })] : [],
    };
  }
  const opt = (n: string, o: Partial<InvestorScenario>): Saved<InvestorScenario> => ({ id: newId(), name: n, plan: { ...sampleInvestorPlan, ...o } });
  return { ...base, role, plan: sampleInvestorPlan, data: { asOf, holdings: isSample ? sampleHoldings(asOf) : [] }, scenarios: isSample ? [opt("Same value in 3 years", { exitMultiple: "1", exitYears: "3" }), opt("3x in 4 years", {}), opt("Half is lost", { exitMultiple: "1", lossPct: "50" })] : [] };
}

export interface AIConfig { provider: import("@finxan/connect").AIProviderId; base: string | null; model: string }
type Theme = "light" | "dark" | "system";
interface AppState {
  all: Workspace[]; ws: Workspace; error: string | null;
  /** Changes the open workspace and saves it. */
  update: <W extends Workspace>(change: (w: W) => W) => void;
  add: (w: Workspace) => void; remove: (id: string) => Promise<void>; open: (id: string) => void;
  theme: Theme; setTheme: (t: Theme) => void; ai: AIConfig | null; setAI: (a: AIConfig | null) => void;
}
const Ctx = createContext<AppState | null>(null);
export const useApp = () => useContext(Ctx)!;
export const useWS = <R extends Role>(_role: R) => {
  const { ws, update } = useApp();
  type W = Extract<Workspace, { role: R }>;
  return { ws: ws as W, set: (patch: Partial<W>) => update<W>((w) => ({ ...w, ...patch })), setData: (patch: Partial<W["data"]>) => update<W>((w) => ({ ...w, data: { ...w.data, ...patch } })), setPlan: (plan: W["plan"]) => update<W>((w) => ({ ...w, plan })) };
};

export function AppProvider({ children, loading, welcome }: { children: ReactNode; loading: ReactNode; welcome: (add: (w: Workspace) => void) => ReactNode }) {
  const [all, setAll] = useState<Workspace[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>("system");
  const [ai, setAIState] = useState<AIConfig | null>(null);
  const timers = useRef(new Map<string, { t: number; w: Workspace }>());
  const say = (e: unknown) => setError(`Your last change wasn't saved. ${e instanceof Error ? e.message : String(e)}`);

  useEffect(() => {
    (async () => {
      const [list, a, t, c] = [await store.load(), await store.setting("active"), await store.setting("theme"), await store.setting("ai")];
      if (t) setThemeState(t as Theme);
      if (c) setAIState(JSON.parse(c));
      setActive(a); setAll(list);
    })().catch((e) => setFatal(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { document.documentElement.dataset.theme = theme === "system" ? (q.matches ? "dark" : "light") : theme; };
    apply(); q.addEventListener("change", apply); return () => q.removeEventListener("change", apply);
  }, [theme]);

  const flush = useCallback(() => { for (const [, { t, w }] of timers.current) { clearTimeout(t); store.save(w).catch(say); } timers.current.clear(); }, []);
  useEffect(() => { addEventListener("pagehide", flush); return () => removeEventListener("pagehide", flush); }, [flush]);

  /** Sliders change many times a second, so writes wait for a short pause. */
  const queue = (w: Workspace) => {
    clearTimeout(timers.current.get(w.id)?.t);
    timers.current.set(w.id, { w, t: window.setTimeout(() => { timers.current.delete(w.id); store.save(w).then(() => setError(null), say); }, 250) });
  };
  const open = (id: string) => { setActive(id); store.setSetting("active", id).catch(say); };
  const add = (w: Workspace) => { setAll((l) => [...(l ?? []), w]); store.save(w).catch(say); open(w.id); };

  if (fatal) return <div className="mx-auto max-w-lg p-10"><h1 className="text-xl font-semibold">finxan couldn&rsquo;t open your data</h1><p className="mt-2 text-soft">{fatal}</p></div>;
  if (!all) return loading;
  const ws = all.find((w) => w.id === active) ?? all[0];
  if (!ws) return welcome(add);
  const value: AppState = {
    all, ws, error, add, open, theme, ai,
    update: (change) => setAll((l) => l!.map((w) => { if (w.id !== ws.id) return w; const next = change(w as never) as Workspace; queue(next); return next; })),
    remove: async (id) => { clearTimeout(timers.current.get(id)?.t); timers.current.delete(id); await store.remove(id); setAll((l) => l!.filter((w) => w.id !== id)); },
    setTheme: (t) => { setThemeState(t); store.setSetting("theme", t).catch(say); },
    setAI: (a) => { setAIState(a); store.setSetting("ai", JSON.stringify(a)).catch(say); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
