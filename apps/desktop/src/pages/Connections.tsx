import { AI_PROVIDERS, NEW_STATE, aiError, aiProvider, checkStripeKey, listModels, razorpayCsv, stripeProvider, type AIProviderId, type SyncState } from "@finxan/connect";
import { formatMonth, formatValue, paymentMonth, type PaymentRecord } from "@finxan/engine";
import { Button, Choice, Dialog, Field, Notice, Num, Section, TextField } from "@finxan/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, type AIConfig, type Workspace } from "../model";
import { Lead } from "../parts";
import { aiRequest, inApp, secrets, store, stripeGet } from "../platform";
import { ImportCsv } from "./Investor";

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
export function Connections() {
  const { ws } = useApp(); const [csv, setCsv] = useState(false);
  return <><Lead note="Every connection is optional and can only read. finxan has no code that can charge, refund, pay out or transfer money.">Bring in your numbers, or add an AI to explain them.</Lead>
    {ws.role === "investor" ? <Section title="Holdings from a spreadsheet" note="Investor workspaces use CSV files and manual entry in this version."><Button onClick={() => setCsv(true)}>Import a CSV file</Button></Section> : <Payments key={ws.id} />}
    <AiSettings />{csv && <ImportCsv onClose={() => setCsv(false)} />}</>;
}

function Payments() {
  const { ws, update } = useApp();
  const [records, setRecords] = useState<PaymentRecord[] | null>(null), [states, setStates] = useState<Record<string, SyncState>>({}), [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [note, setNote] = useState<string | null>(null), [dialog, setDialog] = useState<"stripe" | "razorpay" | null>(null);
  const load = async () => { setRecords(await store.payments(ws.id)); setStates(await store.syncStates(ws.id)); };
  useEffect(() => { load().catch((e) => { setRecords([]); setErr(text(e)); }); secrets.hasStripe(ws.id).then(setConnected).catch((e) => setErr(text(e))); }, []);

  const sync = async () => {
    setErr(null); setNote(null); let added = 0;
    setBusy("Reading payments from Stripe");
    try {
      for await (const p of stripeProvider().read((r, q) => stripeGet(ws.id, r, q), states.stripe ?? NEW_STATE)) { added += await store.savePayments(ws.id, "stripe", p.records, p.state); setBusy(`${added} new records so far`); }
      setNote(`Stripe is up to date. ${added} new ${added === 1 ? "record" : "records"}.`);
    } catch (e) { setErr(text(e)); }
    setBusy(null); await load().catch((e) => setErr(text(e)));
  };
  const drop = async (p: "stripe" | "razorpay") => { setErr(null); try { await store.deletePayments(ws.id, p); setNote(`Imported ${p === "stripe" ? "Stripe" : "Razorpay"} data was deleted from this computer.`); await load(); } catch (e) { setErr(text(e)); } };
  const disconnect = async () => { setErr(null); try { await secrets.deleteStripe(ws.id); setConnected(false); setNote("Stripe is disconnected and its key is deleted. Imported data is still here until you delete it."); } catch (e) { setErr(text(e)); } };
  const last = (p: string) => (states[p]?.lastSync ? `Last updated ${new Date(states[p]!.lastSync!).toLocaleString()}` : states[p]?.resume ? "Last sync didn’t finish. Sync now continues from where it stopped." : "Not synced yet");
  const has = (p: string) => !!records?.some((r) => r.provider === p);
  const months = useMemo(() => [...new Set((records ?? []).map((r) => r.date.slice(0, 7)))].sort().reverse(), [records]);

  return <>
    {err && <Notice tone="bad">{err}</Notice>}{note && <Notice tone="good">{note}</Notice>}
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="Stripe" note="Payments, refunds, fees and the number of active subscriptions, using a restricted key you create."><p className="mb-3 text-[13px] text-soft" role="status">{busy ?? (connected ? last("stripe") : "Not connected")}{connected && states.stripe?.activeSubscriptions != null && `. ${states.stripe.activeSubscriptions} active subscriptions`}</p>
        <div className="flex flex-wrap gap-2">{connected ? <><Button kind="main" disabled={!!busy} onClick={sync}>{busy ? "Syncing" : "Sync now"}</Button><Button disabled={!!busy} onClick={disconnect}>Disconnect</Button></> : <Button kind="main" disabled={!inApp} onClick={() => setDialog("stripe")}>Connect Stripe</Button>}{has("stripe") && <Button kind="danger" disabled={!!busy} onClick={() => drop("stripe")}>Delete data</Button>}</div>{!inApp && <p className="mt-2 text-[13px] text-soft">Available in the desktop app, which keeps your key in the system keychain.</p>}</Section>
      <Section title="Razorpay" note="Import a payments CSV from your Razorpay Dashboard. A live connection needs a small server, so it isn’t available yet."><p className="mb-3 text-[13px] text-soft">{has("razorpay") ? last("razorpay") : "Nothing imported"}</p><div className="flex flex-wrap gap-2"><Button kind="main" onClick={() => setDialog("razorpay")}>Import CSV</Button>{has("razorpay") && <Button kind="danger" onClick={() => drop("razorpay")}>Delete data</Button>}</div></Section>
    </div>
    {records && records.length > 0 && <Imported records={records} months={months} ws={ws} update={update} done={setNote} />}
    {dialog === "stripe" && <StripeDialog ws={ws} onClose={() => setDialog(null)} onDone={() => { setConnected(true); setDialog(null); setNote("Stripe is connected. Select Sync now to bring in your payments."); }} />}
    {dialog === "razorpay" && <RazorpayDialog onClose={() => setDialog(null)} onSave={async (rows) => { const n = await store.savePayments(ws.id, "razorpay", rows, { ...NEW_STATE, lastSync: new Date().toISOString() }); await load(); setDialog(null); setNote(`${n} new Razorpay ${n === 1 ? "record" : "records"} imported.`); }} />}
  </>;
}

function Imported({ records, months, ws, update, done }: { records: PaymentRecord[]; months: string[]; ws: Workspace; update: ReturnType<typeof useApp>["update"]; done: (s: string) => void }) {
  const now = new Date().toISOString().slice(0, 7); const [month, setMonth] = useState(months.find((m) => m < now) ?? months[0]!);
  const source = records.some((r) => r.provider === "stripe" && r.date.startsWith(month)) ? "connected" : "imported", p = paymentMonth(records, month, ws.currency, source), rev = p.revenue.value;
  const use = () => {
    if (rev.kind !== "money") return;
    if (ws.role === "founder") update((w) => (w.role === "founder" ? { ...w, data: { ...w.data, revenue: { ...rev, source, asOf: month } } } : w) as Workspace);
    else update((w) => (w.role === "owner" && p.average.value.kind === "money" ? { ...w, data: { ...w.data, price: { ...p.average.value, source }, units: { value: String(p.sales), source } } } : w) as Workspace);
    done(ws.role === "founder" ? "Monthly revenue updated from your payments." : "Average price and monthly sales updated from your payments.");
  };
  return <Section title="Imported payments" note={`${records.length} records on this computer. No customer names, emails or card details are kept.`}>
    <div className="flex flex-wrap items-end gap-6"><Field label="Month">{(a) => <select {...a} className="field w-36" value={month} onChange={(e) => setMonth(e.currentTarget.value)}>{months.map((m) => <option key={m} value={m}>{formatMonth(`${m}-01`)}{m === now ? " (not finished)" : ""}</option>)}</select>}</Field><dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">{[["Payments", formatValue(p.gross)], ["Refunds", formatValue(p.refunds)], ["Fees", formatValue(p.fees)]].map(([l, v]) => <div key={l}><dt className="text-soft">{l}</dt><dd className="num font-semibold">{v}</dd></div>)}<div><dt className="text-soft">Payments less refunds</dt><dd className="font-semibold"><Num calc={p.revenue} /></dd></div></dl><Button kind="main" disabled={!p.sales} onClick={use}>{ws.role === "founder" ? "Use as monthly revenue" : "Use as price and sales"}</Button></div>
    {p.skippedOtherCurrency > 0 && <p className="mt-3 text-[13px] text-warn">{p.skippedOtherCurrency} records in other currencies are not counted, because this workspace uses {ws.currency}.</p>}
    <div className="mt-4"><Notice>Payment services don&rsquo;t know your total expenses or your bank balance. Enter both yourself on the Overview page. Remember to count payment fees in your expenses.</Notice></div></Section>;
}

function StripeDialog({ ws, onClose, onDone }: { ws: Workspace; onClose: () => void; onDone: () => void }) {
  const [key, setKey] = useState(""), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const save = async () => {
    const bad = checkStripeKey(key); if (bad) { setKey(""); return setErr(bad); }
    setBusy(true); setErr(null);
    try {
      await secrets.setStripe(ws.id, key); setKey("");
      const r = await stripeGet(ws.id, "balance_transactions", [["limit", "1"]]);
      if (r.status !== 200) { await secrets.deleteStripe(ws.id); throw new Error(r.status === 403 ? "This key can’t read balance transactions. Set that permission to Read in Stripe, then try again." : `Stripe didn’t accept this key (${r.status}). It was not kept.`); }
      onDone();
    } catch (e) { setErr(text(e)); setBusy(false); }
  };
  return <Dialog title="Connect Stripe" onClose={onClose}><div className="space-y-4 text-sm"><ol className="list-decimal space-y-1.5 pl-5"><li>In the Stripe Dashboard, open Developers, then API keys.</li><li>Create a restricted key and name it finxan.</li><li>Set the Balance permission to Read, and Subscriptions to Read if you use them. Leave everything else on None.</li><li>Paste the key here. It starts with rk_live_ or rk_test_.</li></ol><TextField label="Restricted key" type="password" autoComplete="off" value={key} onChange={(v) => { setKey(v); setErr(null); }} error={err} hint="Saved in your system keychain. finxan can use it but can’t show it again." /><div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!key || busy} onClick={save}>{busy ? "Checking" : "Connect"}</Button></div></div></Dialog>;
}

function RazorpayDialog({ onClose, onSave }: { onClose: () => void; onSave: (r: PaymentRecord[]) => Promise<void> }) {
  const file = useRef<HTMLInputElement>(null), [raw, setRaw] = useState<string | null>(null), [unit, setUnit] = useState<"rupees" | "paise">("rupees"), [err, setErr] = useState<string | null>(null);
  const res = useMemo(() => { if (raw === null) return null; try { return razorpayCsv(raw, unit); } catch (e) { return text(e); } }, [raw, unit]);
  const first = typeof res === "object" ? res?.rows[0] : undefined;
  return <Dialog title="Import from Razorpay" onClose={onClose}><div className="space-y-4 text-sm"><p>In the Razorpay Dashboard, open Transactions, then Payments, choose your dates and download the CSV.</p><p className="text-soft">The file is read on this computer. finxan keeps the payment id, amount, fee, currency and date, and ignores names, emails and phone numbers.</p><Button kind={raw ? "quiet" : "main"} onClick={() => file.current?.click()}>{raw ? "Choose another file" : "Choose CSV file"}</Button><input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Razorpay CSV file" onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) setRaw(await f.text()); }} />
    {typeof res === "string" && <Notice tone="bad">{res}</Notice>}{err && <Notice tone="bad">{err}</Notice>}
    {res && typeof res === "object" && <><Choice label="Amounts in this file are in" value={unit} onChange={setUnit} options={[["rupees", "Rupees"], ["paise", "Paise"]]} />{first && <Notice>Check the first payment: {first.currency} {first.amount} on {first.date}. If that looks 100 times too big, choose Paise.</Notice>}<p>{res.rows.length} records ready. {res.skipped.length} lines skipped.</p>{res.skipped.length > 0 && <details><summary>Why lines were skipped</summary><ul className="mt-1 max-h-32 overflow-y-auto text-soft">{res.skipped.slice(0, 100).map((s) => <li key={s.line}>Line {s.line}: {s.reason}</li>)}</ul></details>}<div className="flex justify-end"><Button kind="main" disabled={!res.rows.length} onClick={() => onSave(res.rows).catch((e) => setErr(text(e)))}>Import {res.rows.length} records</Button></div></>}</div></Dialog>;
}

function AiSettings() {
  const { ai, setAI } = useApp();
  const [form, setForm] = useState<AIConfig>(ai ?? { provider: "claude", base: null, model: "" }), [key, setKey] = useState(""), [saved, setSaved] = useState(false), [models, setModels] = useState<string[]>([]), [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null), [busy, setBusy] = useState(false);
  const p = aiProvider(form.provider), needsBase = form.provider === "compatible" || form.provider === "ollama", base = needsBase ? form.base || (form.provider === "ollama" ? "http://localhost:11434/v1" : "") : null;
  useEffect(() => { setSaved(false); if (form.provider !== "compatible" || base) secrets.hasAI(form.provider, base).then(setSaved).catch(() => setSaved(false)); }, [form.provider, base]);
  const run = async (job: () => Promise<string>) => { setBusy(true); setMsg(null); try { setMsg({ tone: "good", text: await job() }); } catch (e) { setMsg({ tone: "bad", text: text(e) }); } setBusy(false); };
  const saveKey = async () => { if (key) { await secrets.setAI(form.provider, base, key); setKey(""); setSaved(true); } };
  const load = () => run(async () => { await saveKey(); const m = await listModels((a, b) => aiRequest(form.provider, base, a, b)); setModels(m); return `${m.length} models found. Choose one below.`; });
  const test = () => run(async () => {
    await saveKey();
    const r = await aiRequest(form.provider, base, "chat", p.request(form.model, "Reply with the word ready.", [{ role: "user", content: "Are you ready?" }], []));
    if (r.status !== 200) throw new Error(aiError(r));
    p.read(r.body); setAI({ ...form, base }); return `${p.name} answered. The AI panel now uses ${form.model}.`;
  });
  return <Section title="AI explanations" note="Optional. finxan does all the calculating. The AI only puts the results into words, and you see exactly what’s sent before it goes.">
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2"><Field label="Service">{(a) => <select {...a} className="field" value={form.provider} onChange={(e) => { setForm({ provider: e.currentTarget.value as AIProviderId, base: null, model: "" }); setModels([]); setMsg(null); setKey(""); }}>{AI_PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>
      {needsBase && <TextField label="Address" value={form.base ?? (form.provider === "ollama" ? "http://localhost:11434/v1" : "")} onChange={(b) => setForm({ ...form, base: b })} placeholder="https://example.com/v1" />}
      {!p.local && <TextField label={saved ? "Replace saved key" : "API key"} type="password" autoComplete="off" value={key} onChange={setKey} hint={saved ? "A key is saved in your system keychain." : `Create one at ${p.keyHelp}.`} />}
      <Field label="Model" hint="Load the list, or type a model name.">{(a) => <><input {...a} list="ai-models" className="field" value={form.model} onChange={(e) => setForm({ ...form, model: e.currentTarget.value })} /><datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist></>}</Field></div>
    {!p.local && <div className="mt-4"><Notice tone="warn">{p.name} bills your own account for every question, including the test. finxan can&rsquo;t see or limit that cost, so set a spending limit with them first.</Notice></div>}
    {msg && <div className="mt-4"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    <div className="mt-4 flex flex-wrap gap-2"><Button kind="main" disabled={busy || !form.model || (!p.local && form.provider !== "compatible" && !saved && !key)} onClick={test}>{busy ? "Working" : "Test connection"}</Button><Button disabled={busy} onClick={load}>Load models</Button>{saved && <Button kind="danger" disabled={busy} onClick={() => run(async () => { await secrets.deleteAI(form.provider, base); setSaved(false); if (ai?.provider === form.provider) setAI(null); return "The key was deleted from your keychain."; })}>Delete key</Button>}</div>
  </Section>;
}
