"use client";
import { Icon, cx } from "@finxan/ui";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BASE } from "./site";

/** Each stop on the way up: who it's for, what they learn, and the real screen that shows it. */
const WHO = [
  { id: "founder", name: "Founders", title: "Know when your cash runs out.", text: "See what a round, a hire or slower growth does to your cash and your share, and when to start raising.", alt: "The founder overview: how long cash lasts, when to start raising and what share they keep" },
  { id: "owner", name: "Business owners", title: "Check you can afford it first.", text: "See your profit, your tightest month and how far sales can fall before you stop covering costs.", alt: "The business overview: lowest cash ahead, monthly profit and how far sales can fall" },
  { id: "investor", name: "Investors", title: "Tell real cash from paper value.", text: "See what each company returned, which values are old and what a sale would have to bring.", alt: "The investor overview: what was invested, what it is worth today and how much is cash received" },
] as const;

/** Points along the scroll, from 0 to 1. Between two points every value moves smoothly. */
type Pose = { at: number; x: number; y: number; s: number; rx: number; ry: number; rz: number };
const WIDE: Pose[] = [
  { at: 0, x: 71, y: 63, s: 0.94, rx: 5, ry: -24, rz: 1 }, { at: 0.13, x: 60, y: 60, s: 0.94, rx: 4, ry: -16, rz: 0 }, { at: 0.24, x: 60, y: 57, s: 0.98, rx: -9, ry: 14, rz: -7 },
  { at: 0.36, x: 67, y: 64, s: 1.06, rx: -20, ry: -22, rz: 2 }, { at: 0.5, x: 67, y: 64, s: 1.06, rx: -16, ry: -13, rz: 0 }, { at: 0.6, x: 67, y: 64, s: 1.06, rx: -21, ry: -25, rz: 2 }, { at: 0.72, x: 67, y: 64, s: 1.06, rx: -16, ry: -12, rz: 0 }, { at: 0.86, x: 66, y: 64, s: 1.08, rx: -20, ry: -21, rz: 1 }, { at: 1, x: 62, y: 128, s: 1.1, rx: -30, ry: -8, rz: 9 },
];
const TALL: Pose[] = [
  { at: 0, x: 50, y: 75, s: 0.86, rx: 5, ry: -22, rz: 1 }, { at: 0.13, x: 50, y: 66, s: 0.88, rx: 4, ry: -14, rz: 0 }, { at: 0.24, x: 50, y: 60, s: 0.95, rx: -9, ry: 14, rz: -6 },
  { at: 0.36, x: 50, y: 69, s: 1, rx: -18, ry: -16, rz: 1 }, { at: 0.5, x: 50, y: 69, s: 1, rx: -14, ry: -9, rz: 0 }, { at: 0.6, x: 50, y: 69, s: 1, rx: -19, ry: 15, rz: -1 }, { at: 0.72, x: 50, y: 69, s: 1, rx: -14, ry: 8, rz: 0 }, { at: 0.86, x: 50, y: 69, s: 1, rx: -18, ry: -14, rz: 1 }, { at: 1, x: 50, y: 135, s: 1, rx: -28, ry: 0, rz: 8 },
];
const ease = (t: number) => t * t * (3 - 2 * t), span = (p: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (p - a) / (b - a)))), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const at = (list: Pose[], p: number): Pose => { const i = Math.max(1, list.findIndex((k) => k.at >= p)), a = list[i - 1]!, b = list[i] ?? list.at(-1)!, t = span(p, a.at, b.at); return { at: p, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), s: mix(a.s, b.s, t), rx: mix(a.rx, b.rx, t), ry: mix(a.ry, b.ry, t), rz: mix(a.rz, b.rz, t) }; };
/** Where each stop begins and ends. */
const STOPS = [0.3, 0.52, 0.69, 0.88] as const;
const stopAt = (p: number) => (p < STOPS[1] ? 0 : p < STOPS[2] ? 1 : 2);

/** Every layer's style at one point of the scroll. The server draws point 0, so the page looks right before any script runs. */
function scene(p: number, tall: boolean): Record<string, CSSProperties> {
  const l = at(tall ? TALL : WIDE, p), away = span(p, 0.1, 0.36), part = span(p, 0, 0.26), end = span(p, 0.86, 0.99), start = (tall ? TALL : WIDE)[0]!, put = (x: number, y: number, s = 1) => `translate3d(${x.toFixed(2)}vw,${y.toFixed(2)}vh,0) scale(${s.toFixed(3)})`;
  const near = at(tall ? TALL : WIDE, Math.min(p, 0.13)), fade = (a: number, b: number, c: number, d: number) => span(p, a, b) * (1 - span(p, c, d)), copy = 1 - span(p, 0.03, 0.12);
  const say = (i: number): CSSProperties => { const o = i === 0 ? fade(0.3, 0.36, 0.49, 0.525) : i === 1 ? fade(0.515, 0.555, 0.66, 0.695) : fade(0.685, 0.725, 0.85, 0.89); return { opacity: +o.toFixed(3), transform: `translate3d(0,${((1 - o) * 26).toFixed(1)}px,0)` }; };
  return {
    lap: { transform: `translate3d(${l.x.toFixed(2)}vw,${l.y.toFixed(2)}vh,0) scale(${l.s.toFixed(3)}) rotateX(${l.rx.toFixed(2)}deg) rotateY(${l.ry.toFixed(2)}deg) rotateZ(${l.rz.toFixed(2)}deg)` },
    peak: { transform: put(near.x, near.y + away * 95, mix(1, 1.12, part)), opacity: 1 },
    far: { transform: put(-part * 6 - away * 10, away * 60) },
    left: { transform: put(-part * 26, part * 30 + away * 60, 1 + part * 0.35) },
    right: { transform: put(start.x - 50 + part * 24, part * 34 + away * 60, 1 + part * 0.3) },
    front: { transform: put(0, part * 80 + away * 40, 1 + part * 0.6) },
    top: { transform: put(0, mix(-75, 6, end), mix(1.2, 1.7, end)), opacity: end > 0 ? 1 : 0 },
    bottom: { transform: put(0, mix(75, -4, end), mix(1.2, 1.8, end)), opacity: end > 0 ? 1 : 0 },
    haze: { opacity: +span(p, 0.92, 1).toFixed(3) },
    copy: { opacity: +copy.toFixed(3), transform: `translate3d(0,${(-(1 - copy) * 48).toFixed(1)}px,0)`, visibility: copy < 0.02 ? "hidden" : "visible" },
    say0: say(0), say1: say(1), say2: say(2),
    tabs: { opacity: +(1 - end).toFixed(3) },
  };
}
const FIRST = scene(0, false);

const KEYS = [14, 14, 14, 13, 12, 8];
/** Rows of keys and a trackpad, drawn once. */
const Keyboard = () => <svg viewBox="0 0 300 196" className="absolute inset-0 size-full" aria-hidden><rect x="22" y="14" width="256" height="96" rx="4" fill="#0a1016" />{KEYS.flatMap((n, r) => { const w = 252 / n; return Array.from({ length: n }, (_, i) => { const x = r === 5 ? [0, 17, 34, 51, 72, 172, 193, 214][i]! : i * w, kw = r === 5 ? [15, 15, 15, 19, 98, 19, 19, 38][i]! : w - 2; return <rect key={`${r}-${i}`} x={24.5 + x} y={16.5 + r * 15.4} width={kw} height={r === 0 ? 10 : 13} rx="2" fill="#1d2831" />; }); })}<rect x="98" y="122" width="104" height="62" rx="5" fill="#26323c" stroke="#3a4853" strokeWidth=".7" /></svg>;

function Laptop({ who }: { who: number }) {
  return <>
    <div className="lap-base" aria-hidden><i className="under" /><i className="edge front" /><i className="edge back" /><i className="edge side l" /><i className="edge side r" /><div className="deck"><Keyboard /></div></div>
    <div className="lap-lid"><i className="shell" aria-hidden /><i className="rim top" aria-hidden /><i className="rim l" aria-hidden /><i className="rim r" aria-hidden /><div className="glass-front"><div className="screen">{WHO.map((w, i) => (["light", "dark"] as const).map((t) => <img key={w.id + t} src={`${BASE}/app/${w.id}-${t}.webp`} width={1600} height={970} alt={i === who ? w.alt : ""} aria-hidden={i !== who} loading={i === 0 && t === "light" ? "eager" : "lazy"} className={cx(t, i === who && "on")} />))}</div></div></div>
  </>;
}

/** The opening scene. A laptop on a mountain top lifts off as you scroll, and shows finxan for each kind of person. */
export function Takeoff() {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), [who, setWho] = useState(0), [still, setStill] = useState(false), [flying, setFlying] = useState(false);
  useEffect(() => {
    const el = root.current!, box = stage.current!, layers = [...box.querySelectorAll<HTMLElement>("[data-l]")], calm = matchMedia("(prefers-reduced-motion: reduce)");
    let now = -1, frame = 0, seen = 0;
    const tall = () => innerWidth < 900;
    const draw = (p: number) => { const s = scene(p, tall()); for (const l of layers) Object.assign(l.style, s[l.dataset.l!]); };
    const target = () => (calm.matches ? 0 : Math.min(1, Math.max(0, -el.getBoundingClientRect().top / (el.offsetHeight - innerHeight))));
    const step = () => {
      const t = target(), gap = t - now;
      // Follows the scroll with a little weight, and catches up at once after a jump.
      now = now < 0 || Math.abs(gap) > 0.35 ? t : Math.abs(gap) < 0.0004 ? t : now + gap * 0.16;
      draw(now);
      const w = stopAt(now); if (!calm.matches && w !== seen) { seen = w; setWho(w); }
      setFlying(now > 0.2);
      frame = now === t ? 0 : requestAnimationFrame(step);
    };
    const wake = () => { frame ||= requestAnimationFrame(step); }, resize = () => { now = -1; wake(); }, mode = () => { setStill(calm.matches); resize(); };
    mode(); addEventListener("scroll", wake, { passive: true }); addEventListener("resize", resize); calm.addEventListener("change", mode);
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", wake); removeEventListener("resize", resize); calm.removeEventListener("change", mode); };
  }, []);
  const jump = (i: number) => { if (still) return setWho(i); const el = root.current!, p = [0.42, 0.61, 0.78][i]!; scrollTo({ top: el.offsetTop + (el.offsetHeight - innerHeight) * p, behavior: "smooth" }); };
  const cloud = (n: string) => `${BASE}/sky/${n}.webp`;
  return <section ref={root} className="fly" aria-label="Welcome">
    <noscript><style>{".fly{height:100svh}"}</style></noscript>
    <div ref={stage} data-sky className="fly-stage">
      <div aria-hidden className="sky-art"><div data-l="far" className="layer" style={FIRST.far}><img src={cloud("cloud-3")} alt="" className="c-far a" /><img src={cloud("cloud-1")} alt="" className="c-far b" /></div>
        <div data-l="peak" className="pin" style={FIRST.peak}><img src={cloud("peak")} alt="" className="peak" /></div>
        <div data-l="right" className="layer" style={FIRST.right}><img src={cloud("cloud-2")} alt="" className="c-mid r" /><img src={cloud("cloud-3")} alt="" className="c-mid r2" /></div></div>
      <div className="lap-space"><div data-l="lap" className="lap" style={FIRST.lap}><Laptop who={who} /></div></div>
      <div aria-hidden className="sky-art"><div data-l="left" className="layer" style={FIRST.left}><img src={cloud("cloud-1")} alt="" className="c-mid l" /></div><div data-l="front" className="layer" style={FIRST.front}><img src={cloud("cloud-near")} alt="" className="c-near a" /><img src={cloud("cloud-near")} alt="" className="c-near b" /></div></div>
      <div data-l="copy" className="wrap fly-copy" style={FIRST.copy}><h1 className="headline text-[clamp(2.35rem,min(5vw,8.4vh),4.6rem)]">See what a money decision does before you make it.</h1>
        <p className="mt-5 max-w-[42ch] text-lg text-soft">finxan is a private desktop app for founders, business owners and investors.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/download/" className="cta cta-main">Download<Icon name="next" /></Link><Link href="#try" className="cta cta-quiet">Try it here</Link></div><p className="mt-4 text-sm text-soft max-[899px]:hidden">Free during beta. No account needed.</p></div>
      <div className="wrap fly-say">{WHO.map((w, i) => <div key={w.id} data-l={`say${i}`} style={FIRST[`say${i}`]}><p className="text-lg font-semibold text-soft">{w.name}</p><h2 className="headline mt-2 text-[clamp(1.9rem,min(4vw,7vh),3.6rem)]">{w.title}</h2><p className="mt-4 max-w-[36ch] text-lg text-soft max-[899px]:mt-2 max-[899px]:text-base">{w.text}</p></div>)}</div>
      <div aria-hidden className="sky-art"><div data-l="top" className="layer" style={FIRST.top}><img src={cloud("cloud-near")} alt="" className="c-end a" /></div><div data-l="bottom" className="layer" style={FIRST.bottom}><img src={cloud("cloud-near")} alt="" className="c-end b" /></div><div data-l="haze" className="haze" style={FIRST.haze} /></div>
      <div data-l="tabs" className="fly-tabs" style={FIRST.tabs} role="group" aria-label="See finxan for">{WHO.map((w, i) => <button key={w.id} type="button" onClick={() => jump(i)} aria-pressed={(flying || still) && i === who}>{w.name}</button>)}</div>
    </div></section>;
}
