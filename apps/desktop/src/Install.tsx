import { Button, Icon, Logo } from "@finxan/ui";
import { useState, useSyncExternalStore, type ReactNode } from "react";

/** The phone version: puts finxan on the home screen, where it opens full screen and works offline. */
interface Ask extends Event { prompt(): Promise<{ outcome: string }> }
let ask: Ask | null = null; const watch = new Set<() => void>();
const set = (a: Ask | null) => { ask = a; watch.forEach((f) => f()); };
const added = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Runs before the first screen, because Android offers to install only once. */
export function prepare() {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); set(e as Ask); });
  if (import.meta.env.PROD) navigator.serviceWorker?.register("./sw.js").catch(() => {});
  // Asks the phone not to clear the saved numbers when it runs low on space.
  if (added()) void navigator.storage?.persist?.().catch(() => {});
}

export function Install({ children }: { children: ReactNode }) {
  const now = useSyncExternalStore((f) => { watch.add(f); return () => watch.delete(f); }, () => ask);
  const [skip, setSkip] = useState(() => added() || sessionStorage.getItem("finxan:browser") === "1"), [done, setDone] = useState(false);
  if (skip) return children;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const steps = apple ? ["Tap the Share button. In newer versions of Safari, tap the three dots first.", "Choose Add to Home Screen, then Add.", "Open finxan from your home screen."] : ["Open your browser’s menu.", "Choose Install app or Add to Home screen.", "Open finxan from your home screen."];
  const add = async () => { const r = await now!.prompt(); set(null); if (r.outcome === "accepted") setDone(true); };
  return <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 py-5">
    <span className="display flex items-center gap-2.5 text-lg font-bold"><Logo size={28} />finxan</span>
    <div className="flex flex-1 flex-col justify-center py-8">
      <h1 className="display text-4xl leading-[1.08] font-bold">{done ? "finxan is on its way" : `Add finxan to your ${apple ? "home screen" : "phone"}`}</h1>
      <p className="mt-4 text-soft">{done ? "Your phone is adding it. Open it from your home screen or app list." : "It opens like any other app and works without the internet. Your numbers stay on this phone."}</p>
      {done ? null : now ? <Button kind="main" className="mt-8 !h-12 !text-base" onClick={add}>Install finxan</Button>
        : <ol className="card mt-8 divide-y divide-line px-5">{steps.map((s, i) => <li key={s} className="flex items-start gap-4 py-4"><span className="display w-5 shrink-0 text-xl font-bold text-act">{i + 1}</span><span className="pt-0.5">{s}</span></li>)}</ol>}
      {!done && <><Button kind="ghost" className="mt-5 self-start" onClick={() => { sessionStorage.setItem("finxan:browser", "1"); setSkip(true); }}>Use it in the browser instead<Icon name="next" size={16} /></Button>
        {apple && <p className="mt-3 text-sm text-soft">Add it first if you plan to keep it. Numbers you enter in the browser don&rsquo;t move to the home screen version.</p>}</>}
    </div></main>;
}
