"use client";
import { BASE } from "./site";

/** Android browsers built on Chromium let a tap open the phone's own install box. Nothing else does. */
interface Ask extends Event { prompt(): Promise<{ outcome: string }> }
export type Install = "no" | "ready" | "done";
let ask: Ask | null = null, state: Install = "no", begun = false; const watch = new Set<() => void>();
const set = (s: Install) => { state = s; watch.forEach((f) => f()); };
export const current = () => state;
export const follow = (f: () => void) => { watch.add(f); return () => { watch.delete(f); }; };

/** Android only: on a computer these details would offer the phone version instead of the real app. */
export function offer() {
  if (begun) return; begun = true;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e as Ask; set("ready"); });
  addEventListener("appinstalled", () => set("done"));
  const l = document.createElement("link"); l.rel = "manifest"; l.href = `${BASE}/phone/manifest.webmanifest`; document.head.append(l);
}
/** Has to be called straight from a tap. */
export async function install() {
  const a = ask; if (!a) return;
  ask = null;
  const { outcome } = await a.prompt();
  if (outcome !== "accepted") return set("no");
  // Saves the offline copy now, so the first opening works without the internet too.
  void navigator.serviceWorker?.register(`${BASE}/phone/sw.js`, { scope: `${BASE}/phone/` }).catch(() => {});
  set("done");
}
