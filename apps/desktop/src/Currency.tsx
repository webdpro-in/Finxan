import { D, changeCurrency, currencyName, currencyPlaces, formatMoney, formatValue, type Currency } from "@finxan/engine";
import { Button, Choice, CurrencyOptions, Dialog, Field, Notice, TextField } from "@finxan/ui";
import { useState } from "react";
import { hasNumbers, roleData, sampleWorkspace, today, useApp, type Workspace } from "./model";
import { sheets } from "./platform";
import { keyResults } from "@finxan/connect";

/** Moves the open workspace to another currency. finxan never looks up a rate: the person enters it, and it stays visible. */
export function CurrencyDialog({ onClose, start }: { onClose: () => void; start?: Currency }) {
  const { ws, update, say } = useApp();
  const [to, setTo] = useState<Currency>(start ?? ws.currency), [how, setHow] = useState<"convert" | "keep">("convert"), [rate, setRate] = useState(""), [date, setDate] = useState(today()), [err, setErr] = useState<string | null>(null);
  const same = to === ws.currency, blank = !hasNumbers(ws), ask = !same && !ws.isSample && !blank;
  const good = /^\d*\.?\d+$/.test(rate.trim()) && new D(rate.trim()).gt(0), convert = ask && how === "convert";
  const next = (): Workspace => {
    if (ws.isSample) return { ...sampleWorkspace(ws.role, to), id: ws.id, name: ws.name } as Workspace;
    const r = rate.trim().replace(/^\./, "0."), moved = changeCurrency(ws, to, convert ? { rate: r, date } : undefined);
    return { ...moved, rate: convert ? { from: ws.currency, to, rate: r, date } : undefined } as Workspace;
  };
  const apply = async () => {
    try {
      const before = ws, link = ask ? await sheets.link(ws.id) : null, after = next();
      // A linked sheet holds amounts in the old currency, so it must not keep writing them here.
      if (link) await sheets.save(ws.id, null);
      update(() => after);
      say({ text: `Now in ${currencyName(to)}.${link ? " Your spreadsheet was unlinked." : ""}`, undo: () => { update(() => before); if (link) void sheets.save(before.id, link); } });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const first = (w: Workspace) => keyResults(roleData(w)).find((c) => c.value.kind === "money"), was = convert && good && date ? first(ws) : undefined, now = was && first(next());
  return <Dialog title="Change currency" onClose={onClose}><div className="space-y-5 text-sm">
    <Field label="Currency">{(a) => <select {...a} className="field" value={to} onChange={(e) => { setTo(e.currentTarget.value as Currency); setErr(null); }}><CurrencyOptions /></select>}</Field>
    {ws.isSample && !same && <p className="text-soft">These are sample numbers, so finxan starts them again at sizes that suit this currency.</p>}
    {ask && <><Choice label="Your numbers" value={how} onChange={setHow} options={[["convert", "Convert them"], ["keep", "Keep the same numbers"]]} />
      {convert ? <><div className="grid gap-4 sm:grid-cols-2"><TextField label={`1 ${ws.currency} in ${to}`} value={rate} onChange={setRate} placeholder="0.00" autoComplete="off" /><TextField label="Rate date" type="date" value={date} onChange={setDate} /></div><p className="text-soft">finxan doesn&rsquo;t look up rates. Enter the one you want to use, and it stays on record in Settings.{ws.role === "investor" && ` Holdings keep their own currency, and this rate turns them into ${to} for your totals.`}</p>
        {was && now && now.value.kind === "money" && <Notice>{was.label}: {formatValue(was.value)} becomes {formatMoney(new D(now.value.amount), to, currencyPlaces(to) ? "full" : "short")}</Notice>}</> : <p className="text-soft">Choose this if the numbers were in {currencyName(to)} all along.</p>}</>}
    {err && <Notice tone="bad">{err}</Notice>}
    <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button kind="main" disabled={same || (convert && (!good || !date))} onClick={() => void apply()}>Use {to}</Button></div></div></Dialog>;
}
