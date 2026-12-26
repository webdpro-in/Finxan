"use client";
import { TOPICS, instant, question, speakable, topicOf, whatIf, type RoleData, type Topic } from "@finxan/connect";
import { Icon, Num, cx } from "@finxan/ui";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { loadListener, record, type Recording } from "./listener";
import { speaker, type State } from "./speaker";

const OFF: State = { is: "off" };
const TRY: Record<RoleData["role"], string> = { founder: "What if I raise $2 million and hire three people?", owner: "What if I raise prices 5%?", investor: "What if they sell for 5x in 6 years?" };
type Ear = { is: "off" | "listening" | "working" } | { is: "loading"; part: number };

/** Ask about the numbers on screen, by voice or by typing, and hear the answer. Everything is worked out in this browser. */
export function Live({ w }: { w: RoleData }) {
  const [asked, setAsked] = useState<{ topic: Topic | null; text: string }>({ topic: TOPICS[w.role][0]!, text: question(TOPICS[w.role][0]!, "a") }), [typed, setTyped] = useState(""), state = useSyncExternalStore(speaker.subscribe, speaker.now, () => OFF);
  const [ear, setEar] = useState<Ear>({ is: "off" }), [level, setLevel] = useState(0), [err, setErr] = useState<string | null>(null), rec = useRef<Recording | null>(null), aloud = useRef(false), alive = useRef(true);
  const a = useMemo(() => (asked.topic ? instant(w, asked.topic, "a") : whatIf(asked.text, w) ?? instant(w, topicOf(asked.text, w.role), "a")), [w, asked]), text = a.text;
  useEffect(() => { alive.current = true; return () => { alive.current = false; rec.current?.cancel(); speaker.stop(); }; }, []);
  // An answer for old numbers shouldn't keep talking over new ones. A spoken question is answered out loud; others are made ready to play.
  useEffect(() => { if (aloud.current) { aloud.current = false; speaker.say(speakable(text, "a")); return; } const t = setTimeout(() => speaker.prepare(speakable(text, "a")), 700); return () => { clearTimeout(t); speaker.stop(); }; }, [text, asked]);
  const ask = (words: string, topic: Topic | null = null) => { setErr(null); setAsked({ topic, text: words }); };
  const finish = async () => {
    const r = rec.current; if (!r) return;
    rec.current = null; setEar({ is: "working" }); setLevel(0);
    try { const words = await r.done(); if (!alive.current) return; if (words) { aloud.current = true; ask(words); } else setErr("I didn’t hear anything. Try again, a little closer to the microphone."); } catch (e) { if (alive.current) setErr((e as Error).message); }
    if (alive.current) setEar({ is: "off" });
  };
  const talk = async () => {
    if (ear.is === "listening") return finish();
    if (ear.is !== "off") return;
    speaker.wake(); speaker.stop(); setErr(null); setEar({ is: "loading", part: 0 });
    try {
      await loadListener((part) => alive.current && setEar({ is: "loading", part }));
      const r = await record((v) => alive.current && setLevel(v), () => void finish());
      if (!alive.current) return r.cancel();
      rec.current = r; setEar({ is: "listening" });
    } catch (e) { if (alive.current) { setErr((e as Error).message); setEar({ is: "off" }); } }
  };
  const busy = state.is === "loading" || state.is === "making" || state.is === "talking", hint = ear.is === "loading" ? `Getting ready to listen, ${Math.min(99, Math.round(ear.part * 100))}%. This happens once.` : ear.is === "listening" ? "Listening. Pause when you’re done." : ear.is === "working" ? "Working out what you said" : null;
  return <section aria-labelledby="live" className="panel t-blue mt-4 p-5 sm:p-7"><div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:gap-10"><div>
    <div className="flex items-center gap-5"><button type="button" onClick={() => void talk()} aria-label={ear.is === "listening" ? "Stop listening" : "Ask out loud"} data-busy={ear.is === "loading" || ear.is === "working" || undefined} style={{ ["--level" as string]: level } as CSSProperties} className="talk"><Icon name={ear.is === "listening" ? "stop" : "mic"} size={28} /></button><div className="min-w-0"><h3 id="live" className="text-xl font-semibold">Talk to your numbers</h3><p role="status" className="mt-0.5 text-soft">{hint ?? "Tap and ask in English. finxan answers out loud."}</p></div></div>
    {err && <p role="alert" className="mt-3 text-sm font-medium text-bad">{err}</p>}
    <div role="group" aria-label="Questions" className="mt-5 flex flex-wrap gap-2">{TOPICS[w.role].map((t) => <button key={t} type="button" aria-pressed={t === asked.topic} onClick={() => ask(question(t, "a"), t)} className={cx("min-h-10 rounded-[10px] bg-surface px-4 py-2 text-left text-sm font-medium", t === asked.topic ? "text-act ring-2 ring-act" : "text-soft hover:text-ink")}>{question(t, "a")}</button>)}<button type="button" aria-pressed={asked.text === TRY[w.role]} onClick={() => ask(TRY[w.role])} className={cx("min-h-10 rounded-[10px] bg-surface px-4 py-2 text-left text-sm font-medium", asked.text === TRY[w.role] ? "text-act ring-2 ring-act" : "text-soft hover:text-ink")}>{TRY[w.role]}</button></div>
    <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) ask(typed.trim()); }}><input aria-label="Your question" className="field !h-11 min-w-0 flex-1" placeholder="Or type your own question" value={typed} onChange={(e) => setTyped(e.currentTarget.value)} /><button type="submit" className="cta cta-quiet !h-11 !px-5">Ask</button></form></div>
    <div className="card flex flex-col !rounded-[20px] p-5 sm:p-6"><p className="text-sm font-medium text-soft">{asked.text}</p><p data-answer className="mt-2 min-h-20 text-lg leading-relaxed" aria-live="polite">{text}</p>
      {a.calculations.length > 0 && <dl className="mt-2 divide-y divide-line border-t border-line text-sm">{a.calculations.map((c, i) => <div key={i} className="flex justify-between gap-3 py-2"><dt className="text-soft">{c.label}</dt><dd className="font-semibold"><Num calc={c} /></dd></div>)}</dl>}
      <div className="mt-auto pt-4"><button type="button" onClick={() => (busy ? speaker.stop() : speaker.say(speakable(text, "a")))} className="cta cta-main !h-11 !px-5"><Icon name={busy ? "stop" : "sound"} />{busy ? "Stop" : "Hear it live"}</button>
      <p role="status" className="mt-3 min-h-10 text-sm text-soft">{state.is === "loading" ? `Getting the voice, ${Math.round(state.part * 100)}%. This happens once.` : state.is === "making" ? "Getting ready to speak. The first answer takes the longest." : state.is === "talking" ? "Speaking" : state.is === "error" ? "The voice couldn’t load. Check your connection and try again." : "The first time, your browser downloads the voice (about 92 MB) and, if you talk, the listening part (about 77 MB) from Hugging Face. What you say and your numbers stay in this browser."}</p></div></div></div></section>;
}
