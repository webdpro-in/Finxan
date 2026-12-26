"use client";
import { Icon, cx } from "@finxan/ui";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Laptop } from "./laptop";
import { BASE } from "./site";

/** Each stop on the way up: who it's for, what they learn, and the real screen that shows it. */
const WHO = [
  { id: "founder", name: "Founders", title: "Know when your cash runs out.", text: "See what a round, a hire or slower growth does to your cash and your share, and when to start raising.", alt: "The founder overview: how long cash lasts, when to start raising and what share they keep" },
  { id: "owner", name: "Business owners", title: "Check you can afford it first.", text: "See your profit, your tightest month and how far sales can fall before you stop covering costs.", alt: "The business overview: lowest cash ahead, monthly profit and how far sales can fall" },
  { id: "investor", name: "Investors", title: "Tell real cash from paper value.", text: "See what each company returned, which values are old and what a sale would have to bring.", alt: "The investor overview: what was invested, what it is worth today and how much is cash received" },
] as const;

/** Points along the scroll, from 0 to 1. x and y are where the base sits, in percent of the window; `lid` is how far it is open. */
const PARTS = ["x", "y", "s", "rx", "ry", "rz", "lid"] as const;
type Pose = Record<(typeof PARTS)[number] | "at", number>;
const pose = (at: number, x: number, y: number, s: number, rx: number, ry: number, rz: number, lid: number): Pose => ({ at, x, y, s, rx, ry, rz, lid });
// The laptop rests beside each text: right for founders, left for business owners, right for investors. On the way across it banks,
// and the lid leans in while the keyboard tips up.
const WIDE = [
  pose(0, 71, 64, 0.95, -8, -27, 1, 104), pose(0.1, 66, 62, 0.96, -6, -21, 0.5, 104), pose(0.19, 62, 58, 1, 8, 13, 6, 106), pose(0.28, 68, 66, 1.04, 24, -20, 1, 109), pose(0.37, 69, 68, 1.07, 20, -12, 0, 112),
  pose(0.42, 67, 67, 1.05, 23, -17, 0.5, 110), pose(0.485, 50, 70, 0.92, 35, -2, 7, 88), pose(0.55, 33, 67, 1.05, 23, 18, 0.5, 110), pose(0.61, 31, 68, 1.07, 20, 12, 0, 112),
  pose(0.655, 33, 67, 1.05, 23, 17, -0.5, 110), pose(0.72, 50, 70, 0.92, 35, 2, -7, 88), pose(0.785, 67, 67, 1.05, 23, -18, -0.5, 110), pose(0.84, 69, 68, 1.07, 20, -12, 0, 110),
  pose(0.91, 55, 58, 1.04, 42, -10, 2, 0), pose(0.955, 51, 53, 0.98, 50, 0, 3, 0), pose(1, 50, 64, 0.8, 60, 8, 5, 0),
];
const TALL = [
  pose(0, 50, 75, 0.86, -8, -25, 1, 104), pose(0.1, 50, 70, 0.88, -6, -19, 0.5, 104), pose(0.19, 50, 62, 0.92, 8, 12, 5, 106), pose(0.28, 52, 69, 0.96, 23, -18, 1, 109), pose(0.37, 52, 70, 0.98, 19, -10, 0, 112),
  pose(0.42, 52, 69, 0.97, 22, -14, 0.5, 110), pose(0.485, 50, 66, 0.9, 34, -1, 6, 88), pose(0.55, 48, 69, 0.96, 23, 18, 0.5, 110), pose(0.61, 48, 70, 0.98, 19, 10, 0, 112),
  pose(0.655, 48, 69, 0.97, 22, 14, -0.5, 110), pose(0.72, 50, 66, 0.9, 34, 1, -6, 88), pose(0.785, 52, 69, 0.96, 23, -18, -0.5, 110), pose(0.84, 52, 70, 0.98, 19, -10, 0, 110),
  pose(0.91, 50, 58, 1, 42, -9, 2, 0), pose(0.955, 50, 53, 0.98, 50, 0, 3, 0), pose(1, 50, 62, 0.8, 60, 6, 5, 0),
];
const ease = (t: number) => t * t * (3 - 2 * t), span = (p: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (p - a) / (b - a)))), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** One smooth curve through every point: speed never jumps, and it never swings past a point. */
function at(list: Pose[], p: number): Pose {
  const i = Math.min(list.length - 2, Math.max(0, list.findIndex((k) => k.at >= p) - 1)), a = list[i]!, b = list[i + 1]!, h = b.at - a.at, t = Math.min(1, Math.max(0, (p - a.at) / h)), out = { ...a, at: p };
  const slope = (k: (typeof PARTS)[number], n: number) => { const l = list[n - 1], m = list[n]!, r = list[n + 1]; if (!l || !r) return 0; const u = (m[k] - l[k]) / (m.at - l.at), v = (r[k] - m[k]) / (r.at - m.at); return u * v <= 0 ? 0 : (2 * u * v) / (u + v); };
  for (const k of PARTS) out[k] = (2 * t ** 3 - 3 * t * t + 1) * a[k] + (t ** 3 - 2 * t * t + t) * h * slope(k, i) + (3 * t * t - 2 * t ** 3) * b[k] + (t ** 3 - t * t) * h * slope(k, i + 1);
  return out;
}
const stopAt = (p: number) => (p < 0.485 ? 0 : p < 0.72 ? 1 : 2);

/** Every layer's style at one point of the scroll. The server draws point 0, so the page looks right before any script runs. */
function scene(p: number, tall: boolean): Record<string, CSSProperties> {
  const list = tall ? TALL : WIDE, l = at(list, p), away = span(p, 0.1, 0.32), part = span(p, 0, 0.24), end = span(p, 0.94, 0.997), start = list[0]!, put = (x: number, y: number, s = 1) => `translate3d(${x.toFixed(2)}vw,${y.toFixed(2)}vh,0) scale(${s.toFixed(3)})`;
  const near = at(list, Math.min(p, 0.1)), fade = (a: number, b: number, c: number, d: number) => span(p, a, b) * (1 - span(p, c, d)), copy = 1 - span(p, 0.03, 0.11);
  const say = (i: number): CSSProperties => { const o = i === 0 ? fade(0.25, 0.3, 0.41, 0.445) : i === 1 ? fade(0.525, 0.565, 0.645, 0.68) : fade(0.76, 0.8, 0.845, 0.875); return { opacity: +o.toFixed(3), transform: `translate3d(0,${((1 - o) * 26).toFixed(1)}px,0)` }; };
  return {
    lap: { transform: put(l.x, l.y, l.s) },
    peak: { transform: put(near.x, near.y + away * 95, mix(1, 1.12, part)) },
    far: { transform: put(-part * 6 - away * 10, away * 60) },
    left: { transform: put(-part * 26, part * 30 + away * 60, 1 + part * 0.35) },
    right: { transform: put(start.x - 50 + part * 24, part * 34 + away * 60, 1 + part * 0.3) },
    front: { transform: put(0, part * 80 + away * 40, 1 + part * 0.6) },
    top: { transform: put(0, mix(-75, 6, end), mix(1.2, 1.7, end)), opacity: end > 0 ? 1 : 0 },
    bottom: { transform: put(0, mix(75, -4, end), mix(1.2, 1.8, end)), opacity: end > 0 ? 1 : 0 },
    haze: { opacity: +span(p, 0.965, 1).toFixed(3) },
    copy: { opacity: +copy.toFixed(3), transform: `translate3d(0,${(-(1 - copy) * 48).toFixed(1)}px,0)`, visibility: copy < 0.02 ? "hidden" : "visible" },
    say0: say(0), say1: say(1), say2: say(2),
    tabs: { opacity: +(1 - end).toFixed(3) },
  };
}
const FIRST = scene(0, false);

/** The opening scene. A laptop on a mountain top lifts off as you scroll, shows finxan for each kind of person, then closes and flies into the clouds. */
export function Takeoff() {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), glass = useRef<HTMLCanvasElement>(null), picked = useRef(0), [who, setWho] = useState(0), [still, setStill] = useState(false), [flying, setFlying] = useState(false), [real, setReal] = useState<"wait" | "yes" | "no">("wait");
  useEffect(() => {
    const el = root.current!, box = stage.current!, layers = [...box.querySelectorAll<HTMLElement>("[data-l]")], ruler = box.querySelector<HTMLElement>(".ruler")!, calm = matchMedia("(prefers-reduced-motion: reduce)");
    let now = -1, frame = 0, last = 0, gone = false, seen = true, laptop: Laptop | null = null, mx = 0, my = 0, px = 0, py = 0;
    const target = () => (calm.matches ? 0 : Math.min(1, Math.max(0, -el.getBoundingClientRect().top / (el.offsetHeight - innerHeight))));
    const step = (time: number) => {
      const dt = Math.min(50, time - last || 16), t = target(), gap = t - now, tall = innerWidth < 900; last = time;
      // Follows the scroll with a little weight, the same on every screen speed, and catches up at once after a jump.
      now = now < 0 || Math.abs(gap) > 0.35 || Math.abs(gap) < 0.00005 ? t : now + gap * (1 - Math.exp(-dt / 95));
      const s = scene(now, tall); for (const l of layers) Object.assign(l.style, s[l.dataset.l!]);
      if (!calm.matches) { const w = stopAt(now); if (w !== picked.current) { picked.current = w; setWho(w); } } setFlying(now > 0.2);
      let busy = now !== t;
      if (laptop) {
        // Once it has left the peak it drifts a little and leans towards the pointer.
        const l = at(tall ? TALL : WIDE, now), free = calm.matches ? 0 : span(now, 0.12, 0.3), k = 1 - Math.exp(-dt / 220); px += (mx - px) * k; py += (my - py) * k;
        const more = laptop.draw({ x: (l.x / 100) * innerWidth, y: (l.y / 100) * box.clientHeight + Math.sin(time / 1500) * 5 * free, width: ruler.offsetWidth * l.s, rx: l.rx + (py * 2.2 + Math.sin(time / 1900) * 0.5) * free, ry: l.ry + (px * 4 + Math.sin(time / 2300) * 0.8) * free, rz: l.rz + Math.sin(time / 2700) * 0.35 * free, lid: l.lid }, picked.current);
        busy ||= more || free > 0;
      }
      frame = busy && seen ? requestAnimationFrame(step) : 0;
    };
    const wake = () => { if (!frame && seen) { last = 0; frame = requestAnimationFrame(step); } }, resize = () => { now = -1; laptop?.size(innerWidth, box.clientHeight); wake(); }, mode = () => { setStill(calm.matches); resize(); }, lean = (e: PointerEvent) => { if (e.pointerType === "mouse") { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; wake(); } };
    const isDark = () => document.documentElement.dataset.theme === "dark", paint = new MutationObserver(() => { laptop?.dark(isDark()); setTimeout(wake, 400); wake(); }), watch = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; wake(); });
    // The 3D laptop loads after the page is up. Until then, and where 3D isn't available, a still picture of it stands in.
    const shots = (t: string) => WHO.map((w) => `${BASE}/app/${w.id}-${t}.webp`), lost = () => { if (!gone) { laptop = null; setReal("no"); } }, c = glass.current!; c.addEventListener("webglcontextlost", lost);
    void Promise.all([import("./laptop"), document.fonts.load('500 40px "Inter Variable"')]).then(async ([m]) => { if (gone) return; const made = m.makeLaptop(c, { light: shots("light"), dark: shots("dark") }, '"Inter Variable", sans-serif', isDark()); await made.ready; if (gone) return made.dispose(); laptop = made; made.size(innerWidth, box.clientHeight); wake(); requestAnimationFrame(() => requestAnimationFrame(() => setReal("yes"))); }).catch(lost);
    mode(); paint.observe(document.documentElement, { attributeFilter: ["data-theme"] }); watch.observe(el); addEventListener("scroll", wake, { passive: true }); addEventListener("resize", resize); addEventListener("pointermove", lean, { passive: true }); addEventListener("finxan:screen", wake); calm.addEventListener("change", mode);
    return () => { gone = true; cancelAnimationFrame(frame); paint.disconnect(); watch.disconnect(); c.removeEventListener("webglcontextlost", lost); laptop?.dispose(); removeEventListener("scroll", wake); removeEventListener("resize", resize); removeEventListener("pointermove", lean); removeEventListener("finxan:screen", wake); calm.removeEventListener("change", mode); };
  }, []);
  const jump = (i: number) => { if (still) { picked.current = i; setWho(i); dispatchEvent(new Event("finxan:screen")); return; } const el = root.current!, p = [0.37, 0.605, 0.825][i]!; scrollTo({ top: el.offsetTop + (el.offsetHeight - innerHeight) * p, behavior: "smooth" }); };
  const cloud = (n: string) => `${BASE}/sky/${n}.webp`;
  return <section ref={root} className="fly" aria-label="Welcome">
    <noscript><style>{".fly{height:100svh}"}</style></noscript>
    <div ref={stage} data-sky className="fly-stage">
      <div aria-hidden className="sky-art"><div data-l="far" className="layer" style={FIRST.far}><img src={cloud("cloud-3")} alt="" className="c-far a" /><img src={cloud("cloud-1")} alt="" className="c-far b" /></div></div>
      <div data-l="lap" className={cx("pin poster", real === "yes" && "off")} style={FIRST.lap}>{(["light", "dark"] as const).map((t) => real === "no" && (flying || still) ? <img key={t} src={`${BASE}/app/${WHO[who]!.id}-${t}.webp`} alt="" className={cx(t, "plain")} /> : <img key={t} src={`${BASE}/sky/laptop-${t}.webp`} alt="" className={t} />)}</div><i className="ruler" aria-hidden />
      <canvas ref={glass} role="img" aria-label={WHO[who]!.alt} className={cx("lap-3d", real === "yes" && "on")} />
      <div aria-hidden className="sky-art"><div data-l="peak" className="pin" style={FIRST.peak}><img src={cloud("peak")} alt="" className="peak" /></div>
        <div data-l="right" className="layer" style={FIRST.right}><img src={cloud("cloud-2")} alt="" className="c-mid r" /><img src={cloud("cloud-3")} alt="" className="c-mid r2" /></div>
        <div data-l="left" className="layer" style={FIRST.left}><img src={cloud("cloud-1")} alt="" className="c-mid l" /></div><div data-l="front" className="layer" style={FIRST.front}><img src={cloud("cloud-near")} alt="" className="c-near a" /><img src={cloud("cloud-near")} alt="" className="c-near b" /></div></div>
      <div data-l="copy" className="wrap fly-copy" style={FIRST.copy}><h1 className="headline text-[clamp(2.35rem,min(5vw,8.4vh),4.6rem)]">See what a money decision does before you make it.</h1>
        <p className="mt-5 max-w-[42ch] text-lg text-soft">finxan is a private desktop app for founders, business owners and investors.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/download/" className="cta cta-main">Download<Icon name="next" /></Link><Link href="#try" className="cta cta-quiet">Try it here</Link></div><p className="mt-4 text-sm text-soft max-[899px]:hidden">Free during beta. No account needed.</p></div>
      <div className="wrap fly-say">{WHO.map((w, i) => <div key={w.id} data-l={`say${i}`} style={FIRST[`say${i}`]}><p className="text-lg font-semibold text-soft">{w.name}</p><h2 className="headline mt-2 text-[clamp(1.9rem,min(4vw,7vh),3.6rem)]">{w.title}</h2><p className="mt-4 max-w-[36ch] text-lg text-soft max-[899px]:mt-2 max-[899px]:text-base">{w.text}</p></div>)}</div>
      <div aria-hidden className="sky-art"><div data-l="top" className="layer" style={FIRST.top}><img src={cloud("cloud-near")} alt="" className="c-end a" /></div><div data-l="bottom" className="layer" style={FIRST.bottom}><img src={cloud("cloud-near")} alt="" className="c-end b" /></div><div data-l="haze" className="haze" style={FIRST.haze} /></div>
      <div data-l="tabs" className="fly-tabs" style={FIRST.tabs} role="group" aria-label="See finxan for">{WHO.map((w, i) => <button key={w.id} type="button" onClick={() => jump(i)} aria-pressed={(flying || still) && i === who}>{w.name}</button>)}</div>
    </div></section>;
}
