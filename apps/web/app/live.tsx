"use client";
import { TOPICS, instant, question, speakable, topicOf, type RoleData, type Topic } from "@finxan/connect";
import { Icon, cx } from "@finxan/ui";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { speaker, type State } from "./speaker";

const OFF: State = { is: "off" };

/** Ask about the numbers on screen, and hear the answer. finxan works the answer out here, and nothing about it is sent. */
export function Live({ w }: { w: RoleData }) {
  const [topic, setTopic] = useState<Topic | null>(TOPICS[w.role][0]!), [typed, setTyped] = useState(""), state = useSyncExternalStore(speaker.subscribe, speaker.now, () => OFF);
  const text = useMemo(() => instant(w, topic, "a").text, [w, topic]);
  // An answer for old numbers shouldn't keep talking over new ones. The new one is made ready once the sliders rest.
  useEffect(() => { const t = setTimeout(() => speaker.prepare(speakable(text, "a")), 700); return () => { clearTimeout(t); speaker.stop(); }; }, [text]);
  const busy = state.is === "loading" || state.is === "making" || state.is === "talking";
  return <section aria-labelledby="live" className="panel t-blue mt-4 p-5 sm:p-7"><div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:gap-10"><div><h3 id="live" className="text-xl font-semibold">Ask, and hear it live</h3><p className="mt-1 text-soft">The answer uses the numbers above, so change a slider and ask again.</p>
    <div role="group" aria-label="Questions" className="mt-5 flex flex-wrap gap-2">{TOPICS[w.role].map((t) => <button key={t} type="button" aria-pressed={t === topic} onClick={() => setTopic(t)} className={cx("min-h-10 rounded-[10px] bg-surface px-4 py-2 text-left text-sm font-medium", t === topic ? "text-act ring-2 ring-act" : "text-soft hover:text-ink")}>{question(t, "a")}</button>)}</div>
    <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) setTopic(topicOf(typed, w.role)); }}><input aria-label="Your question" className="field !h-11 min-w-0 flex-1" placeholder="Or type a question" value={typed} onChange={(e) => setTyped(e.currentTarget.value)} /><button type="submit" className="cta cta-quiet !h-11 !px-5">Ask</button></form></div>
    <div className="card flex flex-col !rounded-[20px] p-5 sm:p-6"><p className="min-h-24 text-lg leading-relaxed" aria-live="polite">{text}</p><div className="mt-auto pt-4"><button type="button" onClick={() => (busy ? speaker.stop() : speaker.say(speakable(text, "a")))} className="cta cta-main !h-11 !px-5"><Icon name={busy ? "stop" : "sound"} />{busy ? "Stop" : "Hear it live"}</button>
      <p role="status" className="mt-3 min-h-10 text-sm text-soft">{state.is === "loading" ? `Getting the voice, ${Math.round(state.part * 100)}%. This happens once.` : state.is === "making" ? "Getting ready to speak. The first answer takes the longest." : state.is === "talking" ? "Speaking" : state.is === "error" ? "The voice couldn’t load. Check your connection and try again." : "The first time, your browser downloads the voice from Hugging Face, about 92 MB. Your numbers stay here."}</p></div></div></div></section>;
}
