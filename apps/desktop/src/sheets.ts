import { SHEET_FIELDS, readCells, readHoldings, type Book, type SheetLink } from "@finxan/connect";
import { useEffect, useRef } from "react";
import { newId, today, useApp, type Workspace } from "./model";
import { sheets } from "./platform";

export const fieldsFor = (w: Workspace) => (w.role === "founder" ? SHEET_FIELDS.founder : w.role === "owner" ? SHEET_FIELDS[w.simple ? "simple" : "owner"] : []);
export const SHEET_EVENT = "finxan:sheet";

/** Puts the sheet's numbers into a workspace. With `gentle`, a number the person has since typed over is left alone. */
export function applySheet(w: Workspace, book: Book, link: SheetLink, gentle = false): { ws: Workspace; link: SheetLink } {
  const now = { ...link, name: book.name, modified: book.modified, lastSync: new Date().toISOString() };
  if (w.role === "investor") {
    const t = link.table!, r = readHoldings(book, t.sheet, t.fraction, w.currency, newId, t.ids), old = new Set(Object.values(t.ids));
    if (r.skipped.length > t.skipped) throw new Error(`Row ${r.skipped.at(-1)!.line} of your holdings can’t be read: ${r.skipped.at(-1)!.reason}. Nothing was changed.`);
    if (!r.rows.length) throw new Error("No holdings were found in that sheet. Nothing was changed.");
    return { ws: { ...w, data: { ...w.data, holdings: [...w.data.holdings.filter((h) => !old.has(h.id)), ...r.rows] } }, link: { ...now, table: { ...t, skipped: r.skipped.length, ids: r.ids } } };
  }
  const fields = fieldsFor(w), { cells, values } = readCells(book, link, fields, w.currency), data = { ...w.data } as Record<string, unknown>;
  for (const f of fields) {
    const v = values[f.id], was = data[f.id] as { source?: string } | undefined;
    if (v === undefined || (gentle && was?.source !== "connected")) continue;
    data[f.id] = f.money ? { amount: v, currency: w.currency, source: "connected", asOf: today() } : { value: v, source: "connected" };
  }
  return { ws: { ...w, data } as unknown as Workspace, link: { ...now, cells } };
}

/** While finxan is open, a saved change in the sheet shows up here. Files are checked often, online sheets less often. */
export function useSheetSync() {
  const { ws, update, say } = useApp(), live = useRef(ws); live.current = ws;
  useEffect(() => {
    let stop = false, t = 0, told = "";
    const tick = async () => {
      let next = 5000;
      try {
        const link = await sheets.link(ws.id);
        if (link) {
          if (link.kind !== "file") next = 120_000;
          const mod = await sheets.modified(ws.id);
          if (!stop && mod !== link.modified) {
            const book = await sheets.read(ws.id); if (stop) return;
            const before = live.current, r = applySheet(before, book, link, true);
            if (JSON.stringify(r.ws) !== JSON.stringify(before)) { update(() => r.ws); say({ text: `Updated from ${book.name}`, undo: () => update(() => before) }); }
            await sheets.save(ws.id, r.link); if (stop) return;
            dispatchEvent(new CustomEvent(SHEET_EVENT, { detail: null }));
          }
          told = "";
        }
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        if (!stop && m !== told) { told = m; dispatchEvent(new CustomEvent(SHEET_EVENT, { detail: m })); say({ text: `Spreadsheet: ${m}` }); }
        next = 30_000;
      }
      if (!stop) t = window.setTimeout(tick, next);
    };
    t = window.setTimeout(tick, 1000);
    return () => { stop = true; clearTimeout(t); };
  }, [ws.id]);
}
