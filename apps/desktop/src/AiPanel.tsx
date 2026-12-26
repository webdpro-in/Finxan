import { LANGUAGES, TOPICS, aiProvider, applyOps, ask, describe, keyResults, linkedFields, buildQuestion, instant, language, question, systemPrompt, toolsFor, topicOf, whatIf, type Answer, type Lang, type Op, type Topic } from "@finxan/connect";
import { formatValue, type Calc } from "@finxan/engine";
import { Button, Icon, Notice, Num, cx } from "@finxan/ui";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { newId, roleData, useApp, type Workspace } from "./model";
import { CopyDialog } from "./pages/Connections";
import { aiRequest, here, phone, store } from "./platform";
import { TALK_KEY, onLevel, setVoice, useVoice, voice, voicePrefs } from "./voice";

interface Turn { question: string; by: string; tag: string; answer?: Answer; error?: string }
type Mode = "idle" | "listening" | "thinking" | "speaking";
const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
const SAY = { founder: "Add a designer at 6,000 a month from month 3", owner: "Raise my fixed costs by 5%", investor: "Save a scenario where I exit at 5x in 6 years" };
const DECIDE = { founder: "Look at my numbers. What matters most right now, which option fits my goal best, and what should I do next?", owner: "Look at my numbers. What matters most right now, which plan fits my goal best, and what should I do next?", investor: "Look at my portfolio. What matters most right now, what is real cash and what is an estimate, and what would have to happen to reach my target?" };
const LINE: Record<Mode, string> = { idle: "Tap and ask", listening: "Listening. Tap when you’re done", thinking: "Working on it", speaking: "Speaking. Tap to stop" };

/** Renamed when what is shared changes, so an older "yes" never covers something new. */
const AGREED = "ai-ok-3";

/** What the AI wants to change, with old and new values. Nothing happens until the person applies it. */
function Draft({ ops, unsure }: { ops: Op[]; unsure: string[] }) {
  const { ws, update, say } = useApp(), [state, setState] = useState<"open" | "applied" | "dropped">("open"), frozen = useRef<ReturnType<typeof look> | null>(null);
  function look() {
    const w = roleData(ws), next = applyOps(w, ops), was = keyResults(w);
    return { rows: describe(w, ops, true), linked: linkedFields(w, ops), results: keyResults(next).flatMap((c, i) => { const old = was.find((x) => x.label === c.label) ?? was[i]; return old && formatValue(old.value) !== formatValue(c.value) ? [{ label: c.label, before: formatValue(old.value), after: formatValue(c.value) }] : []; }).slice(0, 6) };
  }
  // Once decided, the card keeps showing what was decided on.
  const v = state === "open" ? (frozen.current = look()) : frozen.current!;
  const apply = () => {
    const before = ws, w = applyOps(roleData(ws), ops), saved = ops.flatMap((o) => (o.op === "scenario" ? [{ id: o.id, name: o.name, plan: o.plan }] : []));
    update((x) => ({ ...x, data: w.data, plan: w.plan, scenarios: [...x.scenarios, ...saved] }) as unknown as Workspace);
    setState("applied"); say({ text: "Changes applied.", undo: () => { update(() => before); setState("open"); } });
  };
  const line = (r: { label: string; before: string; after: string }, i: number) => <li key={i} className="py-2"><span className="block text-[13px]">{r.label}</span><span className="num">{r.before && <><span className="text-soft line-through">{r.before}</span><span className="sr-only"> becomes </span><Icon name="next" size={14} className="mx-1.5 inline text-soft" /></>}<strong className="font-semibold">{r.after}</strong></span></li>;
  return <section aria-label="Suggested changes" className={cx("card space-y-3 p-4", state === "open" && "tile-orange !border-corange")}><h3 className="font-semibold">{state === "applied" ? "Changes applied" : state === "dropped" ? "Changes not applied" : "Check these changes"}</h3>
    <ul className="divide-y divide-line">{v.rows.map(line)}</ul>
    {v.results.length > 0 && <details open={state === "open"}><summary className="text-[13px] font-medium">What it does to your results</summary><ul className="divide-y divide-line">{v.results.map(line)}</ul></details>}
    {state === "open" && <>{unsure.length > 0 && <Notice tone="warn"><strong>Check {unsure.join(", ")}.</strong> You didn&rsquo;t give {unsure.length === 1 ? "this number" : "these numbers"}. The AI chose {unsure.length === 1 ? "it" : "them"}.</Notice>}{v.linked.length > 0 && <Notice>{v.linked.join(" and ")} {v.linked.length === 1 ? "comes" : "come"} from a connection. After this, finxan uses your new value instead.</Notice>}
      <div className="flex gap-2"><Button small kind="main" onClick={apply}>Apply changes</Button><Button small onClick={() => setState("dropped")}>Don&rsquo;t apply</Button></div></>}</section>;
}

/** `hold` is true while the talk key is down. */
export function AiPanel({ hold, onClose, onConnect }: { hold: boolean; onClose: () => void; onConnect: () => void }) {
  const { ws, ai } = useApp(), prefs = useVoice();
  const [copy, setCopy] = useState(false), [q, setQ] = useState(""), [review, setReview] = useState<string | null>(null), [turns, setTurns] = useState<Turn[]>([]);
  const [mode, setMode] = useState<Mode>("idle"), [level, setLevel] = useState(0), [err, setErr] = useState<string | null>(null), [always, setAlways] = useState<string | null>(null), [skip, setSkip] = useState(false);
  const end = useRef<HTMLDivElement>(null), now = useRef<Mode>("idle"), starting = useRef<Promise<boolean> | null>(null), since = useRef(0), alive = useRef(true), talk = useRef(0), byVoice = useRef(false);
  const go = (m: Mode) => { now.current = m; if (alive.current) setMode(m); };
  const p = ai && aiProvider(ai.provider), w = roleData(ws), who = ai ? `${ai.provider}:${ai.base ?? ""}` : "";
  useEffect(() => { void end.current?.scrollIntoView({ block: "nearest" }); }, [turns, review, mode]);
  useEffect(() => { store.setting(AGREED).then((v) => alive.current && setAlways(v)).catch(() => {}); }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; void voice.hush().catch(() => {}); void voice.cancel().catch(() => {}); }; }, []);

  const speak = useCallback(async (words: string) => {
    const mine = ++talk.current; setErr(null); go("speaking");
    try { await voice.say(words); } catch (e) { if (alive.current) setErr(text(e)); }
    if (talk.current === mine && now.current === "speaking") { go("idle"); if (byVoice.current && voicePrefs().chat && alive.current) latest.current.begin(); }
  }, []);
  const stop = () => { talk.current++; byVoice.current = false; void voice.hush().catch(() => {}); go("idle"); };
  const reply = (words: string) => { if (voicePrefs().aloud && alive.current) void voice.ready().then((ok) => { if (ok && now.current !== "listening") void speak(words); else if (now.current === "thinking") go("idle"); }).catch(() => go("idle")); else go("idle"); };

  /** finxan's own answer. Nothing leaves the computer. */
  const alone = (asked: string, topic: Topic | null) => {
    const a = (!topic || /\d/.test(asked) ? (prefs.lang === "a" || prefs.lang === "b" ? whatIf(asked, w) : null) : null) ?? instant(w, topic, prefs.lang);
    setTurns((t) => [...t, { question: asked, by: "finxan", tag: language(prefs.lang).tag, answer: { text: a.text, calculations: a.calculations, unmatched: [], messages: [], draft: [], unsure: [] } }]);
    go("thinking"); reply(a.text);
  };
  const send = async (asked: string) => {
    if (!ai || !p) return;
    const last = turns.findLast((t) => t.answer?.messages.length)?.answer, earlier = turns.flatMap((t): Calc[] => t.answer?.calculations ?? []), l = language(prefs.lang);
    if (skip) { setAlways(who); store.setSetting(AGREED, who).catch(() => {}); }
    setReview(null); setQ(""); go("thinking"); setTurns((t) => [...t, { question: asked, by: p.name, tag: l.tag }]);
    const finish = (r: Partial<Turn>) => alive.current && setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, ...r } : x)));
    try { const answer = await ask(p, ai.model, (a, b) => aiRequest(ai.provider, ai.base, a, b), w, asked, last?.messages ?? [], earlier, l.code === "a" || l.code === "b" ? undefined : l.name, newId); finish({ answer }); reply(answer.text); } catch (e) { finish({ error: text(e) }); go("idle"); }
  };
  /** An AI answers when one is connected and allowed. Otherwise finxan answers what it can by itself. */
  const answer = (asked: string) => {
    setErr(null);
    if (ai && p) { if (always === who) void send(asked); else { go("idle"); setReview(asked); } } else { setQ(""); alone(asked, topicOf(asked, ws.role)); }
  };

  const begin = () => {
    if (now.current === "listening" || now.current === "thinking") return;
    talk.current++; byVoice.current = true; setErr(null); setReview(null); setLevel(0); since.current = Date.now(); go("listening");
    starting.current = voice.listen().then(() => true, (e) => { if (alive.current) setErr(text(e)); go("idle"); return false; });
  };
  const done = async () => {
    if (now.current !== "listening") return;
    go("thinking"); setLevel(0);
    if (!(await starting.current)) return go("idle");
    try { const heard = await voice.heard(); if (!alive.current) return; if (heard) answer(heard); else { const chatting = voicePrefs().chat && turns.length > 0; byVoice.current = false; if (!chatting) setErr("I didn’t hear anything. Try again, a little closer to the microphone."); go("idle"); } } catch (e) { if (alive.current) setErr(text(e)); go("idle"); }
  };
  const latest = useRef({ begin, done }); latest.current = { begin, done };
  // Holding the key talks until it is let go. A quick tap keeps listening until you stop speaking.
  useEffect(() => { if (hold) latest.current.begin(); else if (now.current === "listening" && Date.now() - since.current > 400) void latest.current.done(); }, [hold]);
  const held = useRef(hold); held.current = hold;
  useEffect(() => {
    if (mode !== "listening") return;
    let spoke = 0, quiet = Date.now();
    return onLevel((v) => {
      setLevel(Math.min(1, v * 9));
      if (v > 0.012) { spoke++; quiet = Date.now(); }
      if (!held.current && Date.now() - quiet > (spoke > 2 ? 1700 : 9000)) void latest.current.done();
    });
  }, [mode]);

  const tap = () => (mode === "listening" ? void done() : mode === "speaking" ? stop() : mode === "idle" ? begin() : undefined);
  const chips = <div className="grid grid-cols-2 gap-2">{TOPICS[ws.role].map((t) => <button key={t} type="button" lang={language(prefs.lang).tag} disabled={mode === "thinking"} onClick={() => { stop(); alone(question(t, prefs.lang), t); }} className="card !rounded-md min-h-16 px-3 py-2.5 text-left text-[13px] leading-snug font-medium hover:border-edge">{question(t, prefs.lang)}</button>)}</div>;
  const decide = ai && p && <button type="button" disabled={mode === "thinking"} onClick={() => { stop(); answer(DECIDE[ws.role]); }} className="card tile-orange !border-corange flex w-full items-center gap-3 !rounded-md p-3.5 text-left"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-corange text-[#15110b]"><Icon name="spark" size={18} /></span><span><span className="block text-sm font-semibold">{ws.role === "investor" ? "Analyse my portfolio" : "Help me decide"}</span><span className="block text-[13px] text-soft">{p.name} explains, finxan does the maths.</span></span></button>;
  const empty = !turns.length && !review;
  const orb = (size: string) => <button type="button" onClick={tap} aria-label={mode === "listening" ? "Stop listening" : mode === "speaking" ? "Stop speaking" : "Talk to finxan"} data-busy={mode === "thinking" || mode === "speaking" || undefined} style={{ ["--level" as string]: level } as CSSProperties} className={cx("orb isolate shrink-0", size)}><Icon name={mode === "listening" || mode === "speaking" ? "stop" : "mic"} size={empty ? 34 : 20} /></button>;
  return (
    <aside aria-label="Ask AI" className="card flex w-[360px] shrink-0 flex-col overflow-hidden max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-20 max-xl:w-[min(380px,100%)] max-xl:shadow-2xl max-md:w-full">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5"><h2 className="flex-1 text-[15px] font-semibold">Ask finxan</h2>
        <select aria-label="Language" value={prefs.lang} onChange={(e) => { stop(); setVoice({ lang: e.currentTarget.value as Lang }).catch((x) => setErr(text(x))); }} className="field !h-8 !w-auto !px-2 !text-[13px]">{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.own}</option>)}</select>
        <button type="button" aria-label="Close AI panel" onClick={onClose} className="rounded-md p-1.5 text-soft hover:bg-sunken hover:text-ink"><Icon name="close" /></button></header>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {empty && !phone && <div className="grid place-items-center gap-5 pt-8 pb-3">{orb("size-24")}<p role="status" className="text-center font-medium">{LINE[mode]}{mode === "idle" && prefs.fn && <span className="mt-1.5 block font-normal text-soft">or hold <kbd className="rounded-sm border border-edge px-1.5 py-0.5 font-sans text-[13px]">{TALK_KEY}</kbd> and speak</span>}</p></div>}
        {turns.map((t, i) => <article key={i} className="space-y-2.5"><p className="ml-8 w-fit justify-self-end rounded-lg rounded-br-sm bg-act-wash px-3.5 py-2 font-medium">{t.question}</p>{t.error && <Notice tone="bad">{t.error}</Notice>}{t.answer && <><p lang={t.tag} className="leading-relaxed whitespace-pre-line">{t.answer.text}</p>
          {t.answer.draft.length > 0 && <Draft ops={t.answer.draft} unsure={t.answer.unsure} />}
          {t.answer.unmatched.length > 0 && <Notice tone="warn"><strong>Don&rsquo;t rely on: {t.answer.unmatched.join(", ")}.</strong> finxan didn&rsquo;t calculate {t.answer.unmatched.length === 1 ? "this number" : "these numbers"} and you didn&rsquo;t enter {t.answer.unmatched.length === 1 ? "it" : "them"}.</Notice>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-soft">{!phone && <button type="button" aria-label="Listen to this answer" onClick={() => void speak(t.answer!.text)} className="-ml-1.5 flex items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-act hover:bg-sunken"><Icon name="sound" size={16} />Listen</button>}{t.by === "finxan" ? <span>Answered on this {here}</span> : <span>{t.by}{t.answer.unmatched.length === 0 && ", numbers checked"}</span>}</div>
          {t.answer.calculations.length > 0 && <details className="text-[13px]" open={t.by === "finxan"}><summary className="text-soft">See how it was calculated</summary><dl className="mt-2 divide-y divide-line">{t.answer.calculations.map((c, n) => <div key={n} className="flex justify-between gap-3 py-1.5"><dt className="text-soft">{c.label}</dt><dd className="text-right font-medium"><Num calc={c} /></dd></div>)}</dl></details>}</>}</article>)}
        {err && <Notice tone="bad">{err}</Notice>}
        {!review && mode !== "thinking" && <>{decide}{chips}</>}
        {review && p && <div className="space-y-3 rounded-md border border-edge p-3"><p className="font-semibold">{p.local ? `Send this to ${p.name}?` : `Send this to ${p.name}? It will leave your computer.`}</p><pre className="max-h-64 overflow-auto rounded-sm bg-sunken p-2.5 text-xs whitespace-pre-wrap" tabIndex={0}>{buildQuestion(review, w)}</pre>
          <p className="text-[13px] text-soft">If the AI asks, finxan also sends results from {toolsFor(ws.role).map((t) => t.name.replace("_", " ")).join(", ")}, and how your options compare.{turns.length > 0 && " Earlier questions and answers in this chat are included."} Names of people, customers and companies are never added. It can suggest changes, and only you can apply them.</p><details className="text-[13px]"><summary className="text-soft">Instructions sent with it</summary><p className="mt-1 whitespace-pre-line text-soft">{systemPrompt(ws.role, prefs.lang === "a" || prefs.lang === "b" ? undefined : language(prefs.lang).name)}</p></details>
          <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.currentTarget.checked)} className="mt-0.5" />Send my next questions to {p.name} without showing this</label>
          <div className="flex gap-2"><Button kind="main" small onClick={() => void send(review)}>Agree and send</Button><Button small onClick={() => setReview(null)}>Cancel</Button></div></div>}
        {ai && !review && mode === "idle" && !turns.some((t) => t.answer?.draft.length) && <p className="text-[13px] text-soft">You can also ask for changes, such as &ldquo;{SAY[ws.role]}&rdquo;. You check them before anything changes.</p>}
        {empty && !ai && <p className="pt-1 text-[13px] text-soft">These answers come from finxan and work offline. For open questions{!phone && <> and changes, <button type="button" className="font-medium text-act underline underline-offset-2" onClick={onConnect}>connect an AI</button> or</>}{phone && ","} <button type="button" className="font-medium text-act underline underline-offset-2" onClick={() => setCopy(true)}>copy a summary for ChatGPT</button>.</p>}
        {ai && p && always === who && <p className="text-[13px] text-soft">Questions go to {p.name} without asking first. <button type="button" className="font-medium text-act underline underline-offset-2" onClick={() => { setAlways(null); setSkip(false); store.setSetting(AGREED, "").catch(() => {}); }}>Ask me each time</button></p>}
        <div ref={end} />
      </div>
      {!phone && <label className="flex items-center gap-2.5 border-t border-line px-4 pt-2.5 text-[13px]"><input type="checkbox" checked={prefs.chat} onChange={(e) => setVoice({ chat: e.currentTarget.checked, ...(e.currentTarget.checked ? { aloud: true } : {}) }).catch((x) => setErr(text(x)))} className="size-4 accent-[var(--act)]" /><span><span className="font-medium">Keep talking</span><span className="text-soft">: listen again after each answer</span></span></label>}
      <form className="flex items-center gap-2 border-line p-3" onSubmit={(e) => { e.preventDefault(); if (q.trim() && mode !== "thinking") { stop(); answer(q.trim()); } }}>
        {!empty && !phone && orb("size-10 ml-1.5 mr-1")}<input aria-label="Your question" className="field" placeholder={phone ? "Type a question" : empty ? (ai ? "Ask, or say what to change" : "Or type a question") : LINE[mode]} value={q} onChange={(e) => setQ(e.currentTarget.value)} maxLength={500} /><Button type="submit" kind="main" aria-label="Send" title="Send" className="!px-3" disabled={!q.trim() || mode === "thinking"}><Icon name="send" /></Button></form>
      {copy && <CopyDialog onClose={() => setCopy(false)} />}
    </aside>
  );
}
