import { Button, Icon, Logo, cx } from "@finxan/ui";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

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

const PICTURES = {
  share: "M12 15V3M8 7l4-4 4 4M8 11H5v10h14V11h-3", dots: "M5 12h.01M12 12h.01M19 12h.01", menu: "M12 5h.01M12 12h.01M12 19h.01", add: "M4 4h16v16H4zM12 8v8M8 12h8", open: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
} as const;
type Step = [keyof typeof PICTURES | "logo", string];
const Picture = ({ of }: { of: Step[0] }) => <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-lg bg-act-wash text-act">{of === "logo" ? <Logo size={24} /> : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={of === "dots" || of === "menu" ? 3.5 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={PICTURES[of]} /></svg>}</span>;

/** What this phone's browser can do. Only Chromium browsers let a page open the install box; Apple allows no page to. */
export function guide(ua: string, touch = 0) {
  const phone = /iPhone|iPod/.test(ua), apple = phone || /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  // Browsers inside apps such as LinkedIn can't add anything to the home screen.
  const inside = /LinkedInApp|FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|BytedanceWebview|; wv\)/.test(ua) || (apple && !/Safari\//.test(ua));
  const safari = apple && !/CriOS|FxiOS|EdgiOS|OPT\/|GSA\//.test(ua), fresh = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0) >= 26;
  const last: Step[] = [["add", "Choose Add to Home Screen, then Add."], ["logo", "Open finxan from your home screen."]];
  const steps: Step[] = inside ? [["menu", "Tap the three dots at the top or bottom of this screen."], ["open", `Choose Open in ${apple ? "Safari" : "Chrome"}, or Open in browser.`], ["add", "Add finxan from the page that opens."]]
    : !apple ? [["menu", "Open your browser\u2019s menu."], ["add", "Choose Install app or Add to Home screen."], ["logo", "Open finxan from your home screen."]]
    : safari && phone && fresh ? [["dots", "Tap the three dots beside the address bar."], ["share", "Tap Share."], ...last]
    : [["share", safari && phone ? "Tap Share at the bottom of the screen." : "Tap Share, beside the address bar."], ...last];
  const point = !inside && safari && phone ? (fresh ? "right" as const : "middle" as const) : null;
  return { apple, inside, steps, point };
}

export function Install({ children }: { children: ReactNode }) {
  const now = useSyncExternalStore((f) => { watch.add(f); return () => watch.delete(f); }, () => ask);
  const [skip, setSkip] = useState(() => added() || sessionStorage.getItem("finxan:browser") === "1"), [done, setDone] = useState(false), [copied, setCopied] = useState<boolean | null>(null);
  const { apple, inside, steps, point } = useMemo(() => guide(navigator.userAgent, navigator.maxTouchPoints), []);
  // Android takes a moment to offer the install, so the steps wait instead of flashing past.
  const [wait, setWait] = useState(!apple && !inside);
  useEffect(() => { const t = setTimeout(() => setWait(false), 3000); const ok = () => setDone(true); addEventListener("appinstalled", ok); return () => { clearTimeout(t); removeEventListener("appinstalled", ok); }; }, []);
  if (skip) return children;
  const add = async () => { const r = await now!.prompt(); set(null); setWait(false); if (r.outcome === "accepted") setDone(true); };
  const copy = () => navigator.clipboard.writeText(location.href).then(() => setCopied(true), () => setCopied(false));
  return <main className={cx("mx-auto flex min-h-dvh max-w-xl flex-col px-6 py-5", point && !done && "pb-28")}>
    <span className="display flex items-center gap-2.5 text-lg font-bold"><Logo size={28} />finxan</span>
    <div className={cx("flex flex-1 flex-col py-6", !point && "justify-center")}>
      <h1 className={cx("display leading-[1.08] font-bold", point ? "text-3xl" : "text-4xl")}>{done ? "finxan is on its way" : inside ? `Open this page in ${apple ? "Safari" : "Chrome"}` : `Add finxan to your ${apple ? "home screen" : "phone"}`}</h1>
      <p className={cx("text-soft", point ? "mt-3" : "mt-4")}>{done ? "Your phone is adding it. Open it from your home screen or app list." : inside ? "You\u2019re inside another app, which can\u2019t add finxan to your home screen." : "It opens like any other app and works without the internet. Your numbers stay on this phone."}</p>
      {done ? null : now || wait ? <Button kind="main" className="mt-8 !h-14 !text-lg" disabled={!now} onClick={add}>{now ? "Install finxan" : "Getting ready"}</Button>
        : <><ol className={cx("card divide-y divide-line px-4", point ? "mt-5" : "mt-6")}>{steps.map(([pic, s]) => <li key={s} className="flex items-center gap-4 py-3"><Picture of={pic} /><span>{s}</span></li>)}</ol>
          {inside && <><Button kind="main" className="mt-5 !h-12 !text-base" onClick={copy}><Icon name={copied ? "check" : "copy"} size={18} />{copied ? "Link copied" : "Copy link"}</Button><p role="status" className="mt-3 text-sm text-soft">{copied === false ? `Copying didn\u2019t work. Type ${location.host} in ${apple ? "Safari" : "Chrome"}.` : `Or copy the link and paste it into ${apple ? "Safari" : "Chrome"}.`}</p></>}
          {!apple && !inside && <p className="mt-4 text-sm text-soft">Already added it? Open finxan from your home screen.</p>}</>}
      {!done && <><Button kind="ghost" className="mt-4 self-start" onClick={() => { sessionStorage.setItem("finxan:browser", "1"); setSkip(true); }}>Use it in the browser instead<Icon name="next" size={16} /></Button>
        {apple && !inside && <p className="mt-2 text-sm text-soft">Add it first if you plan to keep it. Numbers you enter in the browser don&rsquo;t move to the home screen version.</p>}</>}
    </div>
    {point && !done && <div aria-hidden className={cx("pointer-events-none fixed inset-x-0 bottom-0 flex flex-col gap-1 border-t border-line bg-page px-3 pt-2 pb-1.5 text-act", point === "right" ? "items-end" : "items-center")}><span className="rounded-full bg-act px-3.5 py-1.5 text-sm font-semibold text-on-act">{point === "right" ? "Tap the three dots" : "Tap Share"}</span><svg className={cx("nudge", point === "right" && "mr-3")} width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v15M6 13l6 6 6-6" /></svg></div>}
  </main>;
}
