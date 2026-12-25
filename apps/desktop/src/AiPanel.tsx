import { aiProvider, ask, buildQuestion, systemPrompt, toolsFor, type Answer } from "@finxan/connect";
import type { Calc } from "@finxan/engine";
import { Button, Icon, Notice, Num } from "@finxan/ui";
import { useEffect, useRef, useState } from "react";
import { roleData, useApp, type Role } from "./model";
import { aiRequest } from "./platform";

const IDEAS: Record<Role, string[]> = {
  founder: ["What changes most with this plan?", "What if the round closes three months late?", "Explain my ownership after the round"],
  owner: ["Can you explain my profit in simple words?", "What happens if sales drop 20%?", "How would a new loan change my cash?"],
  investor: ["How much of my value is still an estimate?", "What if dilution is 40%?", "Explain my IRR"],
};
interface Turn { question: string; answer?: Answer; error?: string }

export function AiPanel({ onClose, onConnect }: { onClose: () => void; onConnect: () => void }) {
  const { ws, ai } = useApp();
  const [q, setQ] = useState(""), [review, setReview] = useState<string | null>(null), [turns, setTurns] = useState<Turn[]>([]), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { void end.current?.scrollIntoView({ block: "nearest" }); }, [turns, review, busy]);
  const p = ai && aiProvider(ai.provider), w = roleData(ws);

  const send = async () => {
    if (!ai || !p || !review) return;
    const question = review, last = turns.findLast((t) => t.answer)?.answer;
    const earlier = turns.flatMap((t): Calc[] => t.answer?.calculations ?? []);
    setReview(null); setQ(""); setBusy(true); setTurns((t) => [...t, { question }]);
    const finish = (r: Partial<Turn>) => setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, ...r } : x)));
    try { finish({ answer: await ask(p, ai.model, (a, b) => aiRequest(ai.provider, ai.base, a, b), w, question, last?.messages ?? [], earlier) }); } catch (e) { finish({ error: e instanceof Error ? e.message : String(e) }); }
    setBusy(false);
  };
  return (
    <aside aria-label="Explain with AI" className="flex w-[360px] shrink-0 flex-col border-l border-line bg-surface max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-20 max-xl:shadow-2xl max-sm:w-full">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3"><Icon name="spark" className="text-act" /><h2 className="flex-1 text-[15px] font-semibold">Explain with AI</h2><button type="button" aria-label="Close AI panel" onClick={onClose} className="rounded-md p-1.5 text-soft hover:bg-sunken hover:text-ink"><Icon name="close" /></button></header>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {!ai || !p ? <div className="space-y-3"><p>An AI can explain your results in plain words. finxan still does all the maths, and works fully without this.</p><p className="text-soft">Use your own account with Claude, OpenAI, Gemini or Perplexity, or run a model on this computer with Ollama.</p><Button kind="main" onClick={onConnect}>Set up an AI</Button></div> : <>
          {!turns.length && !review && <div className="space-y-2"><p className="text-soft">Ask about the numbers on your screen.</p>{IDEAS[ws.role].map((i) => <button key={i} type="button" onClick={() => setReview(i)} className="block w-full rounded-md border border-line px-3 py-2 text-left hover:border-edge hover:bg-sunken">{i}</button>)}</div>}
          {turns.map((t, i) => <article key={i} className="space-y-2.5"><p className="border-l-2 border-corange pl-3 font-medium">{t.question}</p>{t.error && <Notice tone="bad">{t.error}</Notice>}{t.answer && <><p className="leading-relaxed whitespace-pre-line">{t.answer.text}</p>
            {t.answer.unmatched.length > 0 ? <Notice tone="warn"><strong>Don&rsquo;t rely on: {t.answer.unmatched.join(", ")}.</strong> finxan didn&rsquo;t calculate {t.answer.unmatched.length === 1 ? "this number" : "these numbers"} and you didn&rsquo;t enter {t.answer.unmatched.length === 1 ? "it" : "them"}.</Notice> : <p className="flex items-center gap-1.5 text-[13px] text-good"><Icon name="check" size={14} />Every number matches a finxan result or your input</p>}
            {t.answer.calculations.length > 0 && <details className="text-[13px]"><summary className="text-soft">finxan calculated {t.answer.calculations.length} results for this answer</summary><dl className="mt-2 divide-y divide-line">{t.answer.calculations.map((c, n) => <div key={n} className="flex justify-between gap-3 py-1.5"><dt className="text-soft">{c.label}</dt><dd className="text-right font-medium"><Num calc={c} /></dd></div>)}</dl></details>}</>}</article>)}
          {busy && <p role="status" className="text-soft">Waiting for {p.name}</p>}
          {review && <div className="space-y-3 rounded-md border border-edge p-3"><p className="font-semibold">{p.local ? `Send this to ${p.name}?` : `Send this to ${p.name}? It will leave your computer.`}</p><pre className="max-h-64 overflow-auto rounded-sm bg-sunken p-2.5 text-xs whitespace-pre-wrap" tabIndex={0}>{buildQuestion(review, w)}</pre>
            <p className="text-[13px] text-soft">If the AI asks, finxan also sends results from {toolsFor(ws.role).map((t) => t.name.replace("_", " ")).join(", ")}.{turns.length > 0 && " Earlier questions and answers in this chat are included."} Names of people, customers and companies are never added.</p><details className="text-[13px]"><summary className="text-soft">Instructions sent with it</summary><p className="mt-1 whitespace-pre-line text-soft">{systemPrompt(ws.role)}</p></details>
            <div className="flex gap-2"><Button kind="main" small onClick={send}>{p.local ? "Ask" : "Agree and send"}</Button><Button small onClick={() => setReview(null)}>Cancel</Button></div></div>}</>}
        <div ref={end} />
      </div>
      {ai && p && <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); if (q.trim() && !busy) setReview(q.trim()); }}><input aria-label="Your question" className="field" placeholder="Ask about these numbers" value={q} onChange={(e) => setQ(e.currentTarget.value)} maxLength={500} /><Button type="submit" disabled={!q.trim() || busy}>Review</Button></form>}
    </aside>
  );
}
