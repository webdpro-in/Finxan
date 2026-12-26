import { cellName, readHoldings, readNumber, suggest, withLabel, type Book, type CellRef, type Pick, type Scale, type SheetLink } from "@finxan/connect";
import { D, formatMoney } from "@finxan/engine";
import { Button, Choice, Dialog, Field, Notice, Section, cx } from "@finxan/ui";
import { useEffect, useState } from "react";
import { newId, useApp, type Workspace } from "../model";
import { inApp, sheets, type FileChoice } from "../platform";
import { SHEET_EVENT, applySheet, fieldsFor } from "../sheets";
import { Status, text } from "./status";

type Cloud = "google" | "microsoft";
const FROM = { file: "Excel or other file", google: "Google Sheets", microsoft: "Excel online" };
const IN_FULL: [Scale, string][] = [["1", "Full amounts"], ["1000", "Thousands"], ["100000", "Lakh"], ["1000000", "Millions"], ["10000000", "Crore"]];

export function Spreadsheets({ go, importCsv }: { go: (p: string) => void; importCsv?: (() => void) | undefined }) {
  const { ws, update, say } = useApp();
  const [link, setLink] = useState<SheetLink | null>(null), [ready, setReady] = useState({ google: false, microsoft: false });
  const [busy, setBusy] = useState<"file" | Cloud | "sync" | null>(null), [err, setErr] = useState<string | null>(null), [note, setNote] = useState<string | null>(null);
  const [book, setBook] = useState<Book | null>(null), [files, setFiles] = useState<FileChoice[] | null>(null), [ask, setAsk] = useState<Cloud | null>(null);
  const load = () => sheets.link(ws.id).then(setLink).catch((e) => setErr(text(e)));
  useEffect(() => {
    void load(); Promise.all([sheets.ready("google"), sheets.ready("microsoft")]).then(([google, microsoft]) => setReady({ google, microsoft })).catch(() => {});
    const on = (e: Event) => { setErr((e as CustomEvent<string | null>).detail); void load(); };
    addEventListener(SHEET_EVENT, on); return () => removeEventListener(SHEET_EVENT, on);
  }, []);

  const run = async (what: typeof busy, job: () => Promise<void>) => { setBusy(what); setErr(null); setNote(null); try { await job(); } catch (e) { setErr(text(e)); } setBusy(null); };
  const preview = async () => setBook(await sheets.read(ws.id));
  const file = () => run("file", async () => { if (await sheets.pick(ws.id)) { await sheets.save(ws.id, null); setLink(null); await preview(); } });
  const cloud = (kind: Cloud) => { setAsk(null); void run(kind, async () => { const list = await sheets.connect(ws.id, kind); await sheets.save(ws.id, null); setLink(null); if (kind === "google") await preview(); else setFiles(list); }); };
  const sync = () => run("sync", async () => { const r = applySheet(ws, await sheets.read(ws.id), link!); await sheets.save(ws.id, r.link); update(() => r.ws); setLink(r.link); setNote(`Updated from ${r.link.name}.`); });
  const drop = () => run("sync", async () => { await sheets.unlink(ws.id); await sheets.save(ws.id, null); setLink(null); setNote("Disconnected. Your numbers stay in finxan, and the sheet wasn’t changed."); });
  const use = async (l: SheetLink) => {
    const before = ws, r = applySheet(ws, book!, l);
    await sheets.save(ws.id, r.link); update(() => r.ws); setLink(r.link); setBook(null); setErr(null);
    setNote(`Connected to ${r.link.name}. When you save the sheet, finxan updates.`); say({ text: "Numbers updated from your sheet", undo: () => update(() => before) });
  };
  const leave = () => { setBook(null); setFiles(null); if (!link) void sheets.unlink(ws.id).catch(() => {}); };

  return <>
    <h2 className="pt-2 text-lg font-semibold">Spreadsheets</h2>
    {err && <Notice tone="bad">{err}</Notice>}{note && <Notice tone="good" action={link && <Button small kind="main" onClick={() => go("overview")}>Go to dashboard</Button>}>{note}</Notice>}
    {link ? <Section title={link.name} action={<Status is={busy ? "busy" : err ? "fix" : "on"} />}>
      <p className="text-sm text-soft">{FROM[link.kind]}. Last synced {new Date(link.lastSync).toLocaleString()}. finxan reads this sheet and never changes it.</p>
      <p className="mt-2 text-sm">{link.table ? `${Object.keys(link.table.ids).length} ${Object.keys(link.table.ids).length === 1 ? "holding" : "holdings"} from “${link.table.sheet}”` : fieldsFor(ws).filter((f) => link.cells[f.id]).map((f) => `${f.label}: ${link.cells[f.id]!.sheet} ${cellName(link.cells[f.id]!)}`).join(" · ")}</p>
      <div className="mt-4 flex flex-wrap gap-2"><Button kind="main" disabled={!!busy} onClick={sync}>{busy ? "Syncing" : "Sync now"}</Button><Button disabled={!!busy} onClick={() => run(null, () => sheets.open(ws.id))}>{link.kind === "google" ? "Open in Google Sheets" : link.kind === "microsoft" ? "Open in Excel online" : "Open the file"}</Button><Button disabled={!!busy} onClick={() => run("sync", preview)}>Change cells</Button><Button disabled={!!busy} onClick={drop}>Disconnect</Button></div>
    </Section> : <div className="grid gap-4 @3xl:grid-cols-3">
      <Section title="File on this computer" action={<Status is={busy === "file" ? "wait" : "off"} />}><p className="text-sm text-soft">Excel, Numbers exports, LibreOffice or CSV. Files kept in OneDrive, Google Drive, Dropbox or iCloud folders work too.</p>
        <div className="mt-4 flex flex-wrap gap-2"><Button kind="main" disabled={!inApp || !!busy || ws.isSample} onClick={file}>Choose a file</Button>{importCsv && <Button onClick={importCsv}>Import a CSV file</Button>}</div>
        {ws.isSample ? <p className="mt-2 text-[13px] text-soft">Open your own workspace first, so real and sample numbers don&rsquo;t mix.</p> : !inApp && <p className="mt-2 text-[13px] text-soft">Linking is available in the desktop app.</p>}</Section>
      {(["google", "microsoft"] as const).map((k) => <Section key={k} title={k === "google" ? "Google Sheets" : "Excel online"} action={<Status is={busy === k ? "wait" : ready[k] ? "off" : "soon"} />}>
        <p className="text-sm text-soft">{k === "google" ? "Sign in with Google and pick one sheet. finxan sees only that sheet." : "Sign in with Microsoft and pick a workbook from your OneDrive."}</p>
        {ready[k] ? <div className="mt-4 flex gap-2"><Button kind="main" disabled={!!busy || ws.isSample} onClick={() => setAsk(k)}>{busy === k ? "Waiting for your browser" : k === "google" ? "Connect Google Sheets" : "Connect Microsoft"}</Button>{busy === k && <Button onClick={() => void sheets.cancel()}>Cancel</Button>}</div>
          : <p className="mt-3 text-[13px] text-soft">{k === "google" ? "For now, choose File, Download, Microsoft Excel in Google Sheets, then link that file." : "For now, link the workbook from the OneDrive folder on this computer."}</p>}</Section>)}
    </div>}
    {ask && <Dialog title={ask === "google" ? "Connect Google Sheets" : "Connect Microsoft"} onClose={() => setAsk(null)}><div className="space-y-4 text-sm">
      <div><p className="font-semibold">What finxan reads</p><p className="mt-1 text-soft">{ask === "google" ? "Only the sheet you pick, its name and when it last changed." : "Microsoft’s permission covers all files in your OneDrive. finxan lists your Excel workbooks and opens only the one you choose."}</p></div>
      <div><p className="font-semibold">What finxan never does</p><p className="mt-1 text-soft">Change, share or delete a file, or send it anywhere. It&rsquo;s read on this computer.{ask === "google" && " Google’s screen may say “see, edit, create and delete” for that one file. Google has no smaller permission for it, and finxan has no code that writes."}</p></div>
      <p className="text-soft">Your browser opens for the sign-in. finxan never sees your password, and keeps the access in your system keychain.</p>
      <div className="flex justify-end gap-2"><Button onClick={() => setAsk(null)}>Cancel</Button><Button kind="main" onClick={() => cloud(ask)}>Continue in browser</Button></div></div></Dialog>}
    {files && <Dialog title="Choose a workbook" onClose={leave}><div className="space-y-3 text-sm">{files.length ? <ul className="max-h-80 divide-y divide-line overflow-y-auto">{files.map((f) => <li key={f.id}><button type="button" className="flex w-full justify-between gap-4 px-2 py-3 text-left hover:bg-sunken" onClick={() => { setFiles(null); void run("microsoft", async () => { await sheets.choose(ws.id, f.id); await preview(); }); }}><span className="font-medium">{f.name}</span><span className="text-soft">{f.modified.slice(0, 10)}</span></button></li>)}</ul> : <p>No .xlsx workbooks were found in this OneDrive.</p>}</div></Dialog>}
    {book && (ws.role === "investor" ? <Table book={book} link={link} onClose={leave} onUse={use} /> : <Cells book={book} link={link} ws={ws} onClose={leave} onUse={use} />)}
  </>;
}

const base = (b: Book): SheetLink => ({ kind: b.kind, name: b.name, modified: b.modified, lastSync: "", cells: {}, scale: "1" });
type Pane = { book: Book; link: SheetLink | null; onClose: () => void; onUse: (l: SheetLink) => Promise<void> };

/** Pick which cell feeds each number. Suggestions are filled in, and nothing is used until the person agrees. */
function Cells({ book, link, ws, onClose, onUse }: Pane & { ws: Workspace }) {
  const fields = fieldsFor(ws), money = (v: string) => formatMoney(new D(v), ws.currency, "full");
  const [cells, setCells] = useState<Record<string, Pick>>(() => Object.fromEntries(fields.flatMap((f) => { const p = link?.cells[f.id] ?? suggest(book, f); return p ? [[f.id, p]] : []; })));
  const [now, setNow] = useState(fields.find((f) => !cells[f.id])?.id ?? fields[0]!.id), [tab, setTab] = useState(Object.values(cells)[0]?.sheet ?? book.sheets[0]!.name), [scale, setScale] = useState<Scale>(link?.scale ?? "1"), [err, setErr] = useState<string | null>(null);
  const rows = book.sheets.find((s) => s.name === tab)?.rows ?? [], width = Math.min(26, Math.max(1, ...rows.map((r) => r.length)));
  const value = (id: string): { ok?: string; bad?: string } => { const p = cells[id]; if (!p) return {}; const f = fields.find((x) => x.id === id)!; try { const v = readNumber(book, p, f, ws.currency, scale); return { ok: f.money ? money(v) : v }; } catch (e) { return { bad: text(e) }; } };
  const choose = (row: number, col: number) => { const c: CellRef = { sheet: tab, row, col }, next = { ...cells, [now]: withLabel(book, c) }; setCells(next); const open = fields.find((f) => !next[f.id]); if (open) setNow(open.id); };
  const usable = Object.keys(cells).length > 0 && fields.every((f) => !cells[f.id] || value(f.id).ok);
  return <Dialog wide title={`Choose your numbers in ${book.name}`} onClose={onClose}><div className="space-y-4 text-sm">
    <p className="text-soft">Choose a number on the left, then its cell in the sheet. Check each amount before you use it.</p>
    <div className="grid gap-4 md:grid-cols-[250px_minmax(0,1fr)]">
      <div className="space-y-2">{fields.map((f) => { const v = value(f.id), p = cells[f.id]; return <div key={f.id} className="flex items-start gap-1"><button type="button" aria-pressed={now === f.id} onClick={() => { setNow(f.id); if (p) setTab(p.sheet); }} className="min-w-0 flex-1 rounded-md border border-line p-3 text-left hover:bg-sunken aria-pressed:border-corange aria-pressed:bg-warn-wash"><span className="block text-soft">{f.label}</span><span className="num block text-base font-semibold">{v.ok ?? (v.bad ? "Can’t use this cell" : "Choose a cell")}</span>{v.bad ? <span className="text-bad">{v.bad}</span> : p && <span className="text-soft">{p.sheet} {cellName(p)}{p.label && `, “${p.label.text.slice(0, 40)}”`}</span>}</button>{p && <Button small kind="ghost" aria-label={`Clear ${f.label}`} onClick={() => setCells(({ [f.id]: _, ...rest }) => rest)}>Clear</Button>}</div>; })}
        <Field label="Amounts in the sheet are in" hint={`Treated as ${ws.currency}`}>{(a) => <select {...a} className="field" value={scale} onChange={(e) => setScale(e.currentTarget.value as Scale)}>{IN_FULL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field></div>
      <div className="min-w-0"><div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Sheets">{book.sheets.map((s) => <button key={s.name} type="button" aria-pressed={s.name === tab} onClick={() => setTab(s.name)} className="rounded-full border border-line px-3 py-1 aria-pressed:border-edge aria-pressed:bg-act-wash aria-pressed:font-semibold">{s.name}</button>)}</div>
        <div className="max-h-[46vh] overflow-auto rounded-md border border-line" tabIndex={0} role="region" aria-label={`Cells in ${tab}`}><table className="num border-collapse text-[13px]"><thead><tr><th className="sticky top-0 bg-sunken" />{Array.from({ length: width }, (_, c) => <th key={c} scope="col" className="sticky top-0 bg-sunken px-2 py-1 font-medium text-soft">{cellName({ sheet: tab, row: 0, col: c }).slice(0, -1)}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 300).map((r, i) => <tr key={i}><th scope="row" className="sticky left-0 bg-sunken px-2 font-medium text-soft">{i + 1}</th>{Array.from({ length: width }, (_, c) => { const used = fields.find((f) => cells[f.id]?.sheet === tab && cells[f.id]?.row === i && cells[f.id]?.col === c), v = r[c] ?? ""; return <td key={c} className="border border-line p-0">{v && <button type="button" onClick={() => choose(i, c)} aria-label={`${cellName({ sheet: tab, row: i, col: c })}: ${v}${used ? `, used for ${used.label}` : ""}`} className={cx("block max-w-56 min-w-full truncate px-2 py-1.5 text-left hover:bg-sunken", used && "bg-warn-wash font-semibold outline-2 -outline-offset-2 outline-corange")}>{v}</button>}</td>; })}</tr>)}</tbody></table></div>
        {rows.length > 300 && <p className="mt-1 text-soft">Showing the first 300 rows.</p>}</div></div>
    {err && <Notice tone="bad">{err}</Notice>}
    <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!usable} onClick={() => onUse({ ...(link ?? base(book)), cells, scale }).catch((e) => setErr(text(e)))}>Use these numbers</Button></div></div></Dialog>;
}

/** For investors: one row per holding. */
function Table({ book, link, onClose, onUse }: Pane) {
  const { ws } = useApp(), hasTable = (s: Book["sheets"][number]) => s.rows.some((r) => r.some((c) => c.trim().toLowerCase() === "company"));
  const [tab, setTab] = useState(link?.table?.sheet ?? (book.sheets.find(hasTable) ?? book.sheets[0]!).name), [fraction, setFraction] = useState<"no" | "yes">(link?.table?.fraction ? "yes" : "no"), [err, setErr] = useState<string | null>(null);
  let res: ReturnType<typeof readHoldings> | null = null, bad = ""; try { res = readHoldings(book, tab, fraction === "yes", ws.currency, newId, link?.table?.ids); } catch (e) { bad = text(e); }
  return <Dialog wide title={`Choose your holdings in ${book.name}`} onClose={onClose}><div className="space-y-4 text-sm">
    <Field label="Sheet" hint="It needs headings for company, invested and date. For companies you still hold, add ownership_pct, valuation and valuation_date.">{(a) => <select {...a} className="field max-w-xs" value={tab} onChange={(e) => setTab(e.currentTarget.value)}>{book.sheets.map((s) => <option key={s.name}>{s.name}</option>)}</select>}</Field>
    {bad && <Notice tone="bad">{bad}</Notice>}
    {res && <><Choice label="A 1.5% stake is written as" value={fraction} onChange={setFraction} options={[["no", "1.5"], ["yes", "0.015 or 1.5%"]]} />
      <div className="max-h-64 overflow-auto rounded-md border border-line" tabIndex={0} role="region" aria-label="Holdings found"><table className="num w-full text-left"><thead className="text-soft"><tr>{["Company", "Invested", "Date", "You own", "Company value"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr></thead><tbody>{res.rows.map((h) => <tr key={h.id} className="border-t border-line"><td className="px-3 py-2">{h.company}</td><td className="px-3">{formatMoney(new D(h.invested.amount), h.invested.currency)}</td><td className="px-3">{h.date}</td><td className="px-3">{h.ownershipPct.value}%</td><td className="px-3">{formatMoney(new D(h.valuation.amount), h.valuation.currency)}</td></tr>)}</tbody></table></div>
      {res.skipped.length > 0 && <Notice tone="warn">{res.skipped.length} {res.skipped.length === 1 ? "row was" : "rows were"} skipped. {res.skipped[0]!.reason}.</Notice>}</>}
    {err && <Notice tone="bad">{err}</Notice>}
    <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={!res?.rows.length} onClick={() => onUse({ ...(link ?? base(book)), table: { sheet: tab, fraction: fraction === "yes", skipped: res!.skipped.length, ids: link?.table?.ids ?? {} } }).catch((e) => setErr(text(e)))}>Use {res?.rows.length ?? 0} {res?.rows.length === 1 ? "holding" : "holdings"}</Button></div></div></Dialog>;
}
