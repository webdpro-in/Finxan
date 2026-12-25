import { Button, Choice, Dialog, Notice, Section, TextField } from "@finxan/ui";
import { useState } from "react";
import { ROLE_NAME, useApp } from "../model";
import { Lead } from "../parts";
import { inApp } from "../platform";
import { announce, checkForUpdate } from "../updates";

const MESSAGE = { found: "An update is ready. Use the button at the top of the page to install it.", none: "You have the latest version.", off: "Updates aren’t set up in this build. They work in signed releases.", failed: "Couldn’t check for updates. You may be offline. Everything else still works." };
export function Settings() {
  const { ws, update, remove, theme, setTheme } = useApp();
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [err, setErr] = useState<string | null>(null);
  const check = async () => { setBusy(true); const r = await checkForUpdate(); if (r.kind === "found") announce(r.update); setMsg(MESSAGE[r.kind]); setBusy(false); };
  return <><Lead>Settings</Lead>
    <Section title="Appearance"><Choice label="Theme" hideLabel value={theme} onChange={setTheme} options={[["system", "Match my computer"], ["light", "Light"], ["dark", "Dark"]]} /></Section>
    <Section title="This workspace" note={`${ROLE_NAME[ws.role]} workspace in ${ws.currency}. To use another role or currency, create a new workspace from the menu at the top left.`}><div className="flex max-w-md items-end gap-3"><div className="flex-1"><TextField label="Name" value={ws.name} maxLength={60} onChange={(name) => update((w) => ({ ...w, name }))} /></div><Button kind="danger" onClick={() => setAsk(true)}>Delete workspace</Button></div></Section>
    <Section title="Updates" note="finxan checks when it opens and never installs anything until you agree. Your data is backed up before its format changes."><div className="flex flex-wrap items-center gap-3"><Button onClick={check} disabled={busy}>{busy ? "Checking" : "Check for updates"}</Button><span className="text-sm text-soft" role="status">{msg ?? "Version 0.1.0"}</span></div></Section>
    <Section title="Privacy"><ul className="max-w-[70ch] list-disc space-y-1.5 pl-4 text-sm marker:text-soft"><li>There is no account and no tracking.</li><li>{inApp ? "Your data is in a database file on this computer." : "This browser preview keeps data in the browser. The desktop app uses a database file."}</li><li>API keys are kept in your system keychain, never in that file.</li><li>The app goes online only to check for updates, sync a service you connected or send a question you approved to an AI.</li></ul></Section>
    {ask && <Dialog title={`Delete ${ws.name}?`} onClose={() => setAsk(false)}><p className="text-sm">This removes its numbers, scenarios, imported payments and any Stripe key saved for it. You can&rsquo;t undo this.</p>{err && <div className="mt-3"><Notice tone="bad">{err}</Notice></div>}<div className="mt-5 flex justify-end gap-2"><Button onClick={() => setAsk(false)}>Keep it</Button><Button kind="danger" onClick={() => remove(ws.id).catch((e) => setErr(String(e?.message ?? e)))}>Delete workspace</Button></div></Dialog>}</>;
}
