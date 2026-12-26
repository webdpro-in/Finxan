import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { LANGUAGES, language, speakable, type Lang } from "@finxan/connect";
import { useSyncExternalStore } from "react";
import { inApp, store } from "./platform";

export interface VoicePrefs { lang: Lang; voice: string; speed: number; /** Reads each answer aloud. */ aloud: boolean; /** Hold Fn to talk. */ fn: boolean; /** Listens again after each spoken answer. */ chat: boolean }
const FIRST: VoicePrefs = { lang: "a", voice: "af_heart", speed: 1, aloud: true, fn: true, chat: false };

let prefs = FIRST;
const watchers = new Set<() => void>(), tellAll = () => watchers.forEach((w) => w());
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
store.setting("voice").then((v) => { if (v) { const p = { ...FIRST, ...(JSON.parse(v) as Partial<VoicePrefs>) }; prefs = LANGUAGES.some((l) => l.code === p.lang && l.voices.includes(p.voice)) ? p : { ...p, lang: FIRST.lang, voice: FIRST.voice }; tellAll(); } }).catch(() => {});

export const useVoice = () => useSyncExternalStore(watch, () => prefs);
export const voicePrefs = () => prefs;
/** Changing the language also picks a voice that speaks it. */
export function setVoice(change: Partial<VoicePrefs>): Promise<void> {
  const next = { ...prefs, ...change };
  if (!language(next.lang).voices.includes(next.voice)) next.voice = language(next.lang).voices[0]!;
  prefs = next; tellAll();
  return store.setSetting("voice", JSON.stringify(next));
}

const call = <T,>(name: string, args: Record<string, unknown> = {}): Promise<T> => (inApp ? invoke<T>(name, args) : Promise.reject(new Error("Talking needs the finxan desktop app. You can still type your question.")));
export const voice = {
  ready: () => (inApp ? call<boolean>("voice_ready") : Promise.resolve(false)),
  say: (text: string, p = prefs) => call<void>("voice_say", { lang: p.lang, voice: p.voice, speed: p.speed, text: speakable(text, p.lang) }),
  hush: () => (inApp ? call<void>("voice_hush") : Promise.resolve()),
  listen: () => call<void>("voice_listen"),
  heard: () => call<string>("voice_heard", { lang: prefs.lang }),
  cancel: () => (inApp ? call<void>("voice_cancel") : Promise.resolve()),
};
const on = <T,>(name: string, f: (v: T) => void) => { if (!inApp) return () => {}; const off = listen<T>(name, (e) => f(e.payload)); return () => { off.then((o) => o()).catch(() => {}); }; };
export const onLevel = (f: (level: number) => void) => on<number>("voice-level", f);
/** Fn on a Mac. Other computers don't report Fn to apps, so F2 does the same job there. */
export function onTalkKey(f: (down: boolean) => void) {
  const off = on<boolean>("talk-key", (d) => { if (prefs.fn) f(d); });
  const key = (e: KeyboardEvent) => { if (e.key === "F2" && !e.repeat && prefs.fn && !document.querySelector("dialog[open]")) { e.preventDefault(); f(e.type === "keydown"); } };
  addEventListener("keydown", key); addEventListener("keyup", key);
  return () => { off(); removeEventListener("keydown", key); removeEventListener("keyup", key); };
}
export const isMac = /Mac/.test(navigator.userAgent);
export const TALK_KEY = isMac ? "fn" : "F2";
