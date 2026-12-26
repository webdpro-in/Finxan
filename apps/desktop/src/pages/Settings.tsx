import { Button, Choice, Dialog, Field, Notice, Section, Slider, TextField } from "@finxan/ui";
import { currencyName, formatDate } from "@finxan/engine";
import { useEffect, useState } from "react";
import { CurrencyDialog } from "../Currency";
import { ROLE_NAME, useApp } from "../model";
import { Lead } from "../parts";
import { here, inApp, phone } from "../platform";
import { LANGUAGES, instant, language, voiceName, type Lang, TOPICS } from "@finxan/connect";
import { roleData } from "../model";
import { TALK_KEY, isMac, setVoice, useVoice, voice } from "../voice";
import { announce, checkForUpdate } from "../updates";

const MESSAGE = { found: "An update is ready. Use the button at the top of the page to install it.", none: "You have the latest version.", off: "Updates aren’t set up in this build. They work in signed releases.", failed: "Couldn’t check for updates. You may be offline. Everything else still works." };
function Voice() {
  const p = useVoice(), { ws } = useApp(), l = language(p.lang);
  const [playing, setPlaying] = useState(false), [err, setErr] = useState<string | null>(null), [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => { voice.ready().then(setReady, () => setReady(false)); return () => { void voice.hush().catch(() => {}); }; }, []);
  const change = (c: Parameters<typeof setVoice>[0]) => { void voice.hush().catch(() => {}); setVoice(c).catch((e) => setErr(String(e?.message ?? e))); };
  const hear = async () => { setErr(null); if (playing) return void voice.hush(); setPlaying(true); try { await voice.say(instant(roleData(ws), TOPICS[ws.role][0]!, p.lang).text); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setPlaying(false); };
  const group = (sex: "f" | "m") => l.voices.filter((v) => v[1] === sex);
  return <Section title="Voice and language" note="finxan listens and answers in this language. It all happens on this computer, and recordings are never saved. Menus and pages stay in English.">
    {ready === false && <div className="mb-4"><Notice>{inApp ? "The voice files are missing from this build." : "The voice works in the finxan desktop app."}</Notice></div>}
    <div role="group" aria-label="Language" className="grid grid-cols-2 gap-2 @xl:grid-cols-3 @4xl:grid-cols-5">{LANGUAGES.map((x) => <button key={x.code} type="button" aria-pressed={x.code === p.lang} onClick={() => change({ lang: x.code as Lang })} className={x.code === p.lang ? "rounded-md border-2 border-act bg-act-wash px-3 py-2.5 text-left" : "rounded-md border border-line bg-surface px-3 py-2.5 text-left hover:border-edge"}><span lang={x.tag} className="block font-semibold">{x.own}</span><span className="block text-[13px] text-soft">{x.name}, {x.voices.length} {x.voices.length === 1 ? "voice" : "voices"}</span></button>)}</div>
    <div className="mt-5 grid items-end gap-5 @2xl:grid-cols-3"><Field label="Voice">{(f) => <select {...f} className="field" value={p.voice} onChange={(e) => change({ voice: e.currentTarget.value })}>{(["f", "m"] as const).filter((s) => group(s).length).map((s) => <optgroup key={s} label={s === "f" ? "Women" : "Men"}>{group(s).map((v) => <option key={v} value={v}>{voiceName(v).split(",")[0]}</option>)}</optgroup>)}</select>}</Field>
      <Slider label="Speed" value={String(p.speed)} onChange={(v) => change({ speed: +v })} min={0.7} max={1.4} step={0.1} format={(v) => `${v}x`} /><Button icon={playing ? "stop" : "sound"} onClick={hear} disabled={!ready}>{playing ? "Stop" : "Hear this voice"}</Button></div>
    <div className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={p.aloud} onChange={(e) => change({ aloud: e.currentTarget.checked })} />Read answers aloud</label><label className="flex items-center gap-2"><input type="checkbox" checked={p.fn} onChange={(e) => change({ fn: e.currentTarget.checked })} />Hold {TALK_KEY} to talk</label></div>
    {p.fn && isMac && <p className="mt-2 max-w-[70ch] text-[13px] text-soft">If your Mac opens emoji or dictation too, set &ldquo;Press fn key to&rdquo; to &ldquo;Do Nothing&rdquo; in System Settings, under Keyboard. F2 also works.</p>}
    {err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}
    <p className="mt-5 text-[13px] text-soft">Voices: Kokoro-82M (Apache 2.0). Listening: Whisper (MIT). Pronunciation: eSpeak NG (GPL 3), included as a separate program.</p></Section>;
}

export function Settings() {
  const { ws, update, remove, theme, setTheme } = useApp();
  const [msg, setMsg] = useState<string | null>(null), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [money, setMoney] = useState(false), [err, setErr] = useState<string | null>(null);
  const check = async () => { setBusy(true); const r = await checkForUpdate(); if (r.kind === "found") announce(r.update); setMsg(MESSAGE[r.kind]); setBusy(false); };
  return <><Lead>Settings</Lead>
    <Section title="Appearance"><Choice label="Theme" hideLabel value={theme} onChange={setTheme} options={[["light", "Light"], ["dark", "Dark"], ["system", `Match my ${here}`]]} /></Section>
    {!phone && <Voice />}
    <Section title="This workspace" note={`${ROLE_NAME[ws.role]} workspace. To use another role, create a new workspace from the menu at the top left.`}><div className="flex max-w-md items-end gap-3"><div className="flex-1"><TextField label="Name" value={ws.name} maxLength={60} onChange={(name) => update((w) => ({ ...w, name }))} /></div><Button kind="danger" onClick={() => setAsk(true)}>Delete workspace</Button></div><div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2"><span className="text-sm"><span className="block text-[13px] font-medium">Currency</span>{ws.currency}, {currencyName(ws.currency)}</span><Button onClick={() => setMoney(true)}>Change currency</Button>{ws.rate && <span className="text-[13px] text-soft">Converted at 1 {ws.rate.from} = {ws.rate.rate} {ws.rate.to}, rate from {formatDate(ws.rate.date)}</span>}</div></Section>{money && <CurrencyDialog onClose={() => setMoney(false)} />}
    {!phone && <Section title="Updates" note="finxan checks when it opens and never installs anything until you agree. Your data is backed up before its format changes."><div className="flex flex-wrap items-center gap-3"><Button onClick={check} disabled={busy}>{busy ? "Checking" : "Check for updates"}</Button><span className="text-sm text-soft" role="status">{msg ?? "Version 0.1.0"}</span></div></Section>}
    {phone ? <Section title="Your data on this phone"><ul className="max-w-[70ch] list-disc space-y-1.5 pl-4 text-sm marker:text-soft"><li>There is no account and no tracking. Your numbers are never sent anywhere.</li><li>They stay on this phone and don&rsquo;t move to or from finxan on a computer yet.</li><li>If you delete finxan or clear your browser&rsquo;s website data, your numbers are deleted too. Save a PDF report if you need a record.</li><li>It works without the internet. New versions arrive when you open it online.</li></ul></Section> : <Section title="Privacy"><ul className="max-w-[70ch] list-disc space-y-1.5 pl-4 text-sm marker:text-soft"><li>There is no account and no tracking.</li><li>{inApp ? "Your data is in a database file on this computer." : "This browser preview keeps data in the browser. The desktop app uses a database file."}</li><li>API keys are kept in your system keychain, never in that file.</li><li>If you add finxan to Claude, a copy without names is kept for it. Turn this off in Connections to delete the copy.</li><li>The app goes online only to check for updates, sync a service you connected or send a question you approved to an AI.</li></ul></Section>}
    {ask && <Dialog title={`Delete ${ws.name}?`} onClose={() => setAsk(false)}><p className="text-sm">This removes its numbers, scenarios, imported payments and any Stripe key saved for it. You can&rsquo;t undo this.</p>{err && <div className="mt-3"><Notice tone="bad">{err}</Notice></div>}<div className="mt-5 flex justify-end gap-2"><Button onClick={() => setAsk(false)}>Keep it</Button><Button kind="danger" onClick={() => remove(ws.id).catch((e) => setErr(String(e?.message ?? e)))}>Delete workspace</Button></div></Dialog>}</>;
}
