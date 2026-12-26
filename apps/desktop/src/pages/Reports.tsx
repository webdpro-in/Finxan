import { Button, Empty, Notice, Num, Section } from "@finxan/ui";
import { useState } from "react";
import { hasNumbers, today, useApp } from "../model";
import { Lead, Meaning } from "../parts";
import { inApp, phone, saveReport } from "../platform";
import { buildReport, inShort, reportSections } from "../report";

export function Reports({ go }: { go: (p: string) => void }) {
  const { ws } = useApp(); const [done, setDone] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); setErr(null); setDone(null); try { setDone(await saveReport(`finxan-${ws.name}-${today()}`.replace(/[^\p{L}\p{N}-]+/gu, "-"), buildReport(ws))); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(false); };
  if (!hasNumbers(ws)) return <><Lead>A report you can share.</Lead><Empty title="Nothing to report yet" action={<Button kind="main" onClick={() => go("overview")}>Add my numbers</Button>}>Add your numbers first, then save the results as a PDF.</Empty></>;
  return <><Lead note="Every result comes with its formula, your numbers and what it assumes." actions={<Button kind="main" onClick={save} disabled={busy}>{busy ? "Creating" : "Save as PDF"}</Button>}>A report you can share.</Lead>
    {done && <Notice tone="good">{inApp ? `Saved to ${done}` : phone ? `${done} is ready` : `Downloaded ${done}`}</Notice>}{err && <Notice tone="bad">{err}</Notice>}
    <Meaning title="In short" points={inShort(ws)} />
    {reportSections(ws).map((s) => <Section key={s.title} title={s.title}><dl className="divide-y divide-line">{s.results.map((c, i) => <div key={i} className="grid gap-x-6 py-2.5 text-sm sm:grid-cols-[1fr_auto]"><dt><span className="font-medium">{c.label}</span><span className="block text-[13px] text-soft">{c.formula}</span></dt><dd className="font-semibold sm:text-right"><Num calc={c} /></dd></div>)}</dl></Section>)}</>;
}
