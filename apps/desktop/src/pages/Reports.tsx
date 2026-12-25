import { Button, Notice, Num, Section } from "@finxan/ui";
import { useState } from "react";
import { today, useApp } from "../model";
import { Lead } from "../parts";
import { inApp, saveReport } from "../platform";
import { buildReport, reportSections } from "../report";

export function Reports() {
  const { ws } = useApp(); const [done, setDone] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(null); setDone(null); try { setDone(await saveReport(`finxan-${ws.name}-${today()}`.replace(/[^\p{L}\p{N}-]+/gu, "-"), buildReport(ws))); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(false); };
  return <><Lead note="Every result comes with its formula, your numbers and what it assumes." actions={<Button kind="main" onClick={save} disabled={busy}>{busy ? "Creating" : "Save as PDF"}</Button>}>A report you can share.</Lead>
    {done && <Notice tone="good">{inApp ? `Saved to ${done}` : `Downloaded ${done}`}</Notice>}{err && <Notice tone="bad">{err}</Notice>}
    {reportSections(ws).map((s) => <Section key={s.title} title={s.title}><dl className="divide-y divide-line">{s.results.map((c, i) => <div key={i} className="grid gap-x-6 py-2.5 text-sm sm:grid-cols-[1fr_auto]"><dt><span className="font-medium">{c.label}</span><span className="block text-[13px] text-soft">{c.formula}</span></dt><dd className="font-semibold sm:text-right"><Num calc={c} /></dd></div>)}</dl></Section>)}</>;
}
