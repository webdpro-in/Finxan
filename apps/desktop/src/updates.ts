import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useEffect, useState } from "react";
import { inApp, updatesConfigured } from "./platform";

export type CheckResult = { kind: "found"; update: Update } | { kind: "none" | "off" | "failed" };
export async function checkForUpdate(): Promise<CheckResult> {
  if (!inApp || !(await updatesConfigured())) return { kind: "off" };
  try { const update = await check({ timeout: 15_000 }); return update ? { kind: "found", update } : { kind: "none" }; } catch { return { kind: "failed" }; }
}

let found: Update | null = null;
const listeners = new Set<() => void>();
export const announce = (u: Update) => { found = u; listeners.forEach((l) => l()); };

/** Checks quietly at launch. Nothing downloads or installs until the button is pressed. */
export function useUpdate() {
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const l = () => redraw((n) => n + 1);
    listeners.add(l);
    checkForUpdate().then((r) => { if (r.kind === "found") announce(r.update); });
    return () => void listeners.delete(l);
  }, []);
  return {
    available: found && { version: found.version, notes: found.body ?? "" }, busy, error,
    install: async () => {
      setBusy(true); setError(null);
      try { await found!.downloadAndInstall(); await relaunch(); } catch { setError("The update didn't install. You're still on your current version and your data is unchanged. Try again later."); setBusy(false); }
    },
  };
}
