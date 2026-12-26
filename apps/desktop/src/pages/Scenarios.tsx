import { Button, Compare, Empty, Notice, Section, type CompareColumn } from "@finxan/ui";
import { useState } from "react";
import { hasNumbers, newId, useApp, type Saved, type Workspace } from "../model";
import { Lead, RemoveButton } from "../parts";
import { FOUNDER_ROWS, founderColumn } from "./Founder";
import { INVESTOR_ROWS, investorColumn } from "./Investor";
import { ownerColumn, ownerRows } from "./Owner";

const column = (ws: Workspace, id: string): CompareColumn | null => {
  if (ws.role === "founder") { const s = ws.scenarios.find((x) => x.id === id); return s ? founderColumn(s, ws.data, ws.currency) : null; }
  if (ws.role === "owner") { const s = ws.scenarios.find((x) => x.id === id); return s ? ownerColumn(s, ws) : null; }
  const s = ws.scenarios.find((x) => x.id === id); return s ? investorColumn(s, ws) : null;
};
const ROWS = { founder: FOUNDER_ROWS, investor: INVESTOR_ROWS };

export function Scenarios({ go }: { go: (p: string) => void }) {
  const { ws, update } = useApp();
  const list = ws.scenarios as Saved<unknown>[];
  const [picked, setPicked] = useState<string[]>(list.slice(0, 3).map((s) => s.id));
  const word = ws.role === "owner" ? "plan" : "scenario";
  const put = (scenarios: Saved<unknown>[]) => update((w) => ({ ...w, scenarios }) as Workspace);
  const save = () => { const s = { id: newId(), name: `${word === "plan" ? "Plan" : "Scenario"} ${list.length + 1}`, plan: ws.plan }; put([...list, s]); if (picked.length < 3) setPicked([...picked, s.id]); };
  const cols = picked.flatMap((id) => column(ws, id) ?? []);
  return <>
    <Lead note={`Saved ${word}s keep their settings but always use your latest numbers.`} actions={<Button kind="main" icon="plus" disabled={!hasNumbers(ws)} onClick={save}>Save current {word}</Button>}>Put up to three {word}s next to each other.</Lead>
    {!list.length ? <Empty title={`No saved ${word}s`} action={<Button onClick={() => go("overview")}>Go to Overview</Button>}>Move the sliders on the Overview page until you have something worth keeping, then save it here.</Empty> : <>
      <Section title={`Saved ${word}s`} note="Choose which ones to compare."><ul className="divide-y divide-line">{list.map((s) => { const on = picked.includes(s.id); return <li key={s.id} className="flex items-center gap-3 py-2"><input type="checkbox" aria-label={`Compare ${s.name}`} checked={on} disabled={!on && picked.length >= 3} onChange={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} className="size-4 accent-[var(--act)]" /><input aria-label={`Name for ${s.name}`} value={s.name} maxLength={50} onChange={(e) => { const name = e.currentTarget.value; put(list.map((x) => (x.id === s.id ? { ...x, name } : x))); }} className="min-w-0 flex-1 rounded-sm bg-transparent px-1.5 py-1 text-sm font-medium hover:bg-sunken" /><Button small onClick={() => { update((w) => ({ ...w, plan: s.plan }) as Workspace); go("overview"); }}>Open</Button><RemoveButton label={`Delete ${s.name}`} onClick={() => { put(list.filter((x) => x.id !== s.id)); setPicked(picked.filter((x) => x !== s.id)); }} /></li>; })}</ul></Section>
      <Section title="Side by side">{cols.length ? <Compare columns={cols} rows={ws.role === "owner" ? ownerRows(ws) : ROWS[ws.role]} /> : <p className="text-sm text-soft">Tick at least one {word} above.</p>}</Section>
      <Notice>finxan shows what changes. It doesn&rsquo;t score {word}s or suggest one.</Notice></>}
  </>;
}
