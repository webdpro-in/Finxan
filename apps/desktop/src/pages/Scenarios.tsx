import { compareRead, decideOwner, formatValue } from "@finxan/engine";
import { Button, Choice, Compare, Empty, Notice, Num, Section, type CompareColumn } from "@finxan/ui";
import { useState } from "react";
import { hasNumbers, newId, useApp, useWS, type OwnerWS, type Saved, type Workspace } from "../model";
import { Fit, Lead, Meaning, RemoveButton } from "../parts";
import { SAME_EXIT, FOUNDER_ROWS, founderColumn } from "./Founder";
import { INVESTOR_ROWS, investorColumn } from "./Investor";
import { ownerColumn, ownerRows } from "./Owner";

const column = (ws: Workspace, id: string): CompareColumn | null => {
  if (ws.role === "founder") { const s = ws.scenarios.find((x) => x.id === id); return s ? founderColumn(s, ws.data, ws.currency) : null; }
  if (ws.role === "owner") { const s = ws.scenarios.find((x) => x.id === id); return s ? ownerColumn(s, ws) : null; }
  const s = ws.scenarios.find((x) => x.id === id); return s ? investorColumn(s, ws) : null;
};
const ROWS = { founder: FOUNDER_ROWS, investor: INVESTOR_ROWS };

/** Which saved plan fits, judged against the owner's own safety level and what they said matters. */
function OwnerFit({ ws }: { ws: OwnerWS }) {
  const { set, setPlan } = useWS("owner"), { say } = useApp(), goal = ws.ownerGoal ?? { first: "profit" as const }, options = [{ id: "now", name: "Your plan now", plan: ws.plan }, ...ws.scenarios], d = decideOwner(ws.data, options, goal, ws.currency), top = d.list[0]!, next = d.list[1], before = ws.plan;
  return <Section title="Which plan fits you?" note="finxan rules out any plan that takes cash below your safety level."><div className="grid gap-6 @3xl:grid-cols-2"><Choice label="What matters more?" value={goal.first} onChange={(first) => set({ ownerGoal: { first } })} options={[["profit", "More profit"], ["cash", "More cash in the bank"]]} />
    <Fit good={!!d.best} title={d.best ? `“${top.name}” fits your goal best` : "Every plan takes cash below your safety level"} action={top.id !== "now" && d.best ? <Button small kind="main" onClick={() => { setPlan(options.find((o) => o.id === top.id)!.plan); say({ text: `${top.name} is now your plan.`, undo: () => setPlan(before) }); }}>Use this plan</Button> : undefined}><p>{d.best ? "" : `“${top.name}” comes closest. `}Profit is <Num calc={top.results[0]!} className="font-semibold" /> a month, and cash gets as low as <Num calc={top.results[1]!} className="font-semibold" />.</p>{next && <p className="text-soft">Next is “{next.name}”: {formatValue(next.results[0]!.value)} a month, with cash as low as {formatValue(next.results[1]!.value)}{next.meets ? "" : ", which is below your safety level"}.</p>}<p className="text-soft">This checks your numbers only. A higher price can lose customers, and a purchase should earn its cost back, so test that too.</p></Fit></div></Section>;
}

export function Scenarios({ go }: { go: (p: string) => void }) {
  const { ws, update } = useApp();
  const list = ws.scenarios as Saved<unknown>[];
  const [picked, setPicked] = useState<string[]>(list.slice(0, 3).map((s) => s.id));
  const word = ws.role === "owner" ? "plan" : "scenario";
  const put = (scenarios: Saved<unknown>[]) => update((w) => ({ ...w, scenarios }) as Workspace);
  const save = () => { const s = { id: newId(), name: `${word === "plan" ? "Plan" : "Scenario"} ${list.length + 1}`, plan: ws.plan }; put([...list, s]); if (picked.length < 3) setPicked([...picked, s.id]); };
  const cols = picked.flatMap((id) => column(ws, id) ?? []);
  const read = compareRead(ws.role, cols);
  return <>
    <Lead note={`Saved ${word}s keep their settings but always use your latest numbers.`} actions={<Button kind="main" icon="plus" disabled={!hasNumbers(ws)} onClick={save}>Save current {word}</Button>}>{read.head ?? `Put up to three ${word}s next to each other.`}</Lead>
    <Meaning points={read.points} />
    {!list.length ? <Empty title={`No saved ${word}s`} action={<Button onClick={() => go("overview")}>Go to Overview</Button>}>Move the sliders on the Overview page until you have something worth keeping, then save it here.</Empty> : <>
      {ws.role === "owner" && <OwnerFit ws={ws} />}
      <Section title={`Saved ${word}s`} note="Choose which ones to compare."><ul className="divide-y divide-line">{list.map((s) => { const on = picked.includes(s.id); return <li key={s.id} className="flex items-center gap-3 py-2"><input type="checkbox" aria-label={`Compare ${s.name}`} checked={on} disabled={!on && picked.length >= 3} onChange={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} className="size-4 accent-[var(--act)]" /><input aria-label={`Name for ${s.name}`} value={s.name} maxLength={50} onChange={(e) => { const name = e.currentTarget.value; put(list.map((x) => (x.id === s.id ? { ...x, name } : x))); }} className="min-w-0 flex-1 rounded-sm bg-transparent px-1.5 py-1 text-sm font-medium hover:bg-sunken" /><Button small onClick={() => { update((w) => ({ ...w, plan: s.plan }) as Workspace); go("overview"); }}>Open</Button><RemoveButton label={`Delete ${s.name}`} onClick={() => { put(list.filter((x) => x.id !== s.id)); setPicked(picked.filter((x) => x !== s.id)); }} /></li>; })}</ul></Section>
      <Section title="Side by side" note={ws.role === "founder" ? SAME_EXIT : undefined}>{cols.length ? <Compare columns={cols} rows={ws.role === "owner" ? ownerRows(ws) : ROWS[ws.role]} /> : <p className="text-sm text-soft">Tick at least one {word} above.</p>}</Section>
      {ws.role !== "owner" && <Notice>{ws.role === "founder" ? <>To see which round fits your goal, open <button type="button" className="font-medium text-act underline underline-offset-2" onClick={() => go("funding")}>Funding</button>.</> : "These are what-ifs, not predictions. finxan never tells you to buy, sell or hold."}</Notice>}</>}
  </>;
}
