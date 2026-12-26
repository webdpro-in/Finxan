import { invoke } from "@tauri-apps/api/core";
import type { PaymentRecord } from "@finxan/engine";
import type { AIProviderId, Book, Reply, SheetLink, SyncState } from "@finxan/connect";
import type { Workspace } from "./model";

/** The desktop app stores data in SQLite. A plain browser (used for development and UI tests) uses localStorage. */
export const inApp = "__TAURI_INTERNALS__" in window;
/** The version people add to a phone's home screen. It can't hold keys safely, talk or watch files, so those parts are left out. */
export const phone = import.meta.env.MODE === "phone";
export const here = phone ? "phone" : "computer";

interface Row { id: string; name: string; role: string; currency: string; isSample: boolean; body: string }
const K = "finxan:";
const read = <T,>(k: string, or: T): T => { const v = localStorage.getItem(K + k); return v === null ? or : (JSON.parse(v) as T); };
const write = (k: string, v: unknown) => localStorage.setItem(K + k, JSON.stringify(v));
const pack = ({ id, name, role, currency, isSample, ...body }: Workspace): Row => ({ id, name, role, currency, isSample, body: JSON.stringify(body) });
const unpack = (r: Row): Workspace => ({ ...JSON.parse(r.body), id: r.id, name: r.name, role: r.role, currency: r.currency, isSample: r.isSample }) as Workspace;

export const store = {
  async load(): Promise<Workspace[]> { return (inApp ? await invoke<Row[]>("workspaces") : read<Row[]>("workspaces", [])).map(unpack); },
  async save(w: Workspace) {
    if (inApp) return invoke<void>("save_workspace", { workspace: pack(w) });
    const all = read<Row[]>("workspaces", []), i = all.findIndex((r) => r.id === w.id);
    if (i < 0) all.push(pack(w)); else all[i] = pack(w);
    write("workspaces", all);
  },
  async remove(id: string) {
    if (inApp) return invoke<void>("delete_workspace", { id });
    write("workspaces", read<Row[]>("workspaces", []).filter((r) => r.id !== id));
    localStorage.removeItem(`${K}payments:${id}`); localStorage.removeItem(`${K}sync:${id}`);
  },
  async setting(key: string): Promise<string | null> { return inApp ? invoke("setting", { key }) : read<string | null>(`setting:${key}`, null); },
  async setSetting(key: string, value: string) { return inApp ? invoke<void>("save_setting", { key, value }) : write(`setting:${key}`, value); },
  async payments(workspace: string): Promise<PaymentRecord[]> { return inApp ? invoke("payments", { workspace }) : read(`payments:${workspace}`, []); },
  async syncStates(workspace: string): Promise<Record<string, SyncState>> {
    if (inApp) return Object.fromEntries((await invoke<[string, string][]>("sync_states", { workspace })).map(([p, s]) => [p, JSON.parse(s)]));
    return read(`sync:${workspace}`, {});
  },
  async savePayments(workspace: string, provider: string, records: PaymentRecord[], state: SyncState): Promise<number> {
    if (inApp) return invoke("save_payments", { workspace, provider, records, state: JSON.stringify(state) });
    const map = new Map(read<PaymentRecord[]>(`payments:${workspace}`, []).map((r) => [`${r.provider}:${r.id}`, r])), before = map.size;
    records.forEach((r) => map.set(`${r.provider}:${r.id}`, r));
    write(`payments:${workspace}`, [...map.values()]);
    write(`sync:${workspace}`, { ...read<Record<string, SyncState>>(`sync:${workspace}`, {}), [provider]: state });
    return map.size - before;
  },
  async deletePayments(workspace: string, provider: string) {
    if (inApp) return invoke<void>("delete_payments", { workspace, provider });
    write(`payments:${workspace}`, read<PaymentRecord[]>(`payments:${workspace}`, []).filter((r) => r.provider !== provider));
    const s = read<Record<string, SyncState>>(`sync:${workspace}`, {}); delete s[provider]; write(`sync:${workspace}`, s);
  },
};

const desktopOnly = () => Promise.reject(new Error("This needs the finxan desktop app, which keeps keys in your system keychain."));
export const secrets = {
  setStripe: (workspace: string, value: string): Promise<void> => (inApp ? invoke("set_stripe_key", { workspace, value }) : desktopOnly()),
  hasStripe: (workspace: string): Promise<boolean> => (inApp ? invoke("has_stripe_key", { workspace }) : Promise.resolve(false)),
  deleteStripe: (workspace: string): Promise<void> => (inApp ? invoke("delete_stripe_key", { workspace }) : desktopOnly()),
  setAI: (provider: AIProviderId, base: string | null, value: string): Promise<void> => (inApp ? invoke("set_ai_key", { provider, base, value }) : desktopOnly()),
  hasAI: (provider: AIProviderId, base: string | null): Promise<boolean> => (inApp ? invoke("has_ai_key", { provider, base }) : Promise.resolve(false)),
  deleteAI: (provider: AIProviderId, base: string | null): Promise<void> => (inApp ? invoke("delete_ai_key", { provider, base }) : desktopOnly()),
};
export const stripeGet = (workspace: string, resource: string, query: [string, string][]): Promise<Reply> => (inApp ? invoke("stripe_get", { workspace, resource, query }) : desktopOnly());

export async function aiRequest(provider: AIProviderId, base: string | null, action: "chat" | "models", body?: unknown): Promise<Reply> {
  if (inApp) return invoke("ai_request", { provider, base, action, body: body ?? null });
  // Without the desktop app only a local model is reachable, because it needs no key.
  if (provider !== "ollama") return desktopOnly();
  const root = (base || "http://localhost:11434/v1").replace(/\/$/, "");
  const r = await fetch(`${root}/${action === "chat" ? "chat/completions" : "models"}`, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}).catch(() => { throw new Error("Could not reach Ollama. Check that it is running on this computer."); });
  return { status: r.status, body: await r.json().catch(() => null) };
}

export async function saveReport(name: string, bytes: ArrayBuffer): Promise<string> {
  if (inApp) return invoke("save_report", { name, bytes: Array.from(new Uint8Array(bytes)) });
  const file = new File([bytes], `${name}.pdf`, { type: "application/pdf" });
  // A phone saves a file through its share sheet.
  if (phone && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return file.name; } catch (e) { if ((e as Error).name === "AbortError") return ""; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href: url, download: `${name}.pdf` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return `${name}.pdf`;
}
export const updatesConfigured = (): Promise<boolean> => (inApp ? invoke("updates_configured") : Promise.resolve(false));

/** Things that only the desktop app can do outside its own window. */
export const outside = {
  share: (json: string | null): Promise<void> => (inApp ? invoke("share_with_claude", { json }) : Promise.resolve()),
  addon: (): Promise<string> => (inApp ? invoke("open_claude_addon") : desktopOnly()),
  open: (what: "chatgpt" | "claude" | "claude-download"): Promise<void> => {
    if (inApp) return invoke("open_external", { what });
    window.open({ chatgpt: "https://chatgpt.com/", claude: "https://claude.ai/new", "claude-download": "https://claude.com/download" }[what], "_blank", "noopener");
    return Promise.resolve();
  },
};

/** Linked spreadsheets. The page never sees a file path or a sign-in token. */
const call = <T,>(name: string, args: Record<string, unknown> = {}): Promise<T> => (inApp ? invoke<T>(name, args) : Promise.reject(new Error("Linking a spreadsheet needs the finxan desktop app.")));
export interface FileChoice { id: string; name: string; modified: string }
export const sheets = {
  pick: (workspace: string) => call<boolean>("sheet_pick", { workspace }),
  read: (workspace: string) => call<Book>("sheet_read", { workspace }),
  modified: (workspace: string) => call<string>("sheet_modified", { workspace }),
  open: (workspace: string) => call<void>("sheet_open", { workspace }),
  unlink: (workspace: string) => call<void>("sheet_unlink", { workspace }),
  ready: (kind: "google" | "microsoft") => (inApp ? call<boolean>("sheet_ready", { kind }) : Promise.resolve(false)),
  connect: (workspace: string, kind: "google" | "microsoft") => call<FileChoice[]>("sheet_connect", { workspace, kind }),
  choose: (workspace: string, id: string) => call<void>("sheet_choose", { workspace, id }),
  cancel: () => call<void>("sheet_cancel"),
  link: async (workspace: string): Promise<SheetLink | null> => { const v = await store.setting(`sheet:${workspace}`); return v ? (JSON.parse(v) as SheetLink) : null; },
  save: (workspace: string, link: SheetLink | null) => store.setSetting(`sheet:${workspace}`, link ? JSON.stringify(link) : ""),
};
