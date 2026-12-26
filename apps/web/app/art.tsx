"use client";
import { LOGO, cx } from "@finxan/ui";
import { useEffect, useRef, useState } from "react";

/** Plays a short scene when it scrolls into view, and again on hover. It always ends still, in under five seconds.
    Without scripts, or with reduced motion, the finished picture is shown. */
function useScene() {
  const ref = useRef<SVGSVGElement>(null), [run, setRun] = useState(0);
  useEffect(() => {
    const el = ref.current!, card = el.closest("li,section") ?? el, play = () => setRun((n) => n + 1);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { play(); o.disconnect(); } }, { threshold: 0.35 });
    o.observe(el); card.addEventListener("pointerenter", play);
    return () => { o.disconnect(); card.removeEventListener("pointerenter", play); };
  }, []);
  return { ref, run, on: run > 0 ? "play" : "" };
}
const wide = "absolute inset-x-0 bottom-0 h-[300px] w-full";

/** Founder: cash runs down, a round lands, and the runway stretches. */
export function RunwayArt() {
  const { ref, run, on } = useScene(), path = "M24 118L118 216V74L336 250";
  return <svg ref={ref} viewBox="0 0 360 300" aria-hidden className={cx(wide, on)}><g key={run}>
    <path d="M24 250H336" stroke="var(--c-blue)" strokeOpacity=".35" strokeWidth="2" />
    <path d="M118 216L149 250" fill="none" stroke="var(--c-gray)" strokeWidth="3" strokeDasharray="5 6" strokeLinecap="round" />
    <path className="a-fade" style={{ animationDelay: "1.5s" }} d="M24 118L118 216V74L336 250H24Z" fill="var(--c-blue)" fillOpacity=".16" />
    <path className="a-draw" pathLength={1} d={path} fill="none" stroke="var(--c-blue)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
    <g className="a-pop" style={{ animationDelay: ".9s" }}><rect x="74" y="26" width="88" height="34" rx="17" fill="var(--c-orange)" /><text x="118" y="48" textAnchor="middle" fontSize="14" fontWeight="600" fill="#15110b">New round</text></g>
    <g className="a-pop" style={{ animationDelay: "1.9s" }}><circle cx="336" cy="250" r="15" fill="var(--c-blue)" fillOpacity=".25" /><circle cx="336" cy="250" r="7" fill="var(--c-blue)" /></g>
  </g></svg>;
}

/** Business owner: a purchase takes a bite out of cash, which stays above the safety line and recovers. */
export function AffordArt() {
  const { ref, run, on } = useScene(), h = [150, 164, 92, 108, 126, 146, 168];
  return <svg ref={ref} viewBox="0 0 360 300" aria-hidden className={cx(wide, on)}><g key={run}>
    {h.map((v, i) => <g key={i}><rect x={30 + i * 44} y="70" width="32" height="190" rx="9" fill="var(--c-green)" fillOpacity=".14" /><rect className="a-grow" style={{ animationDelay: `${0.12 * i}s` }} x={30 + i * 44} y={260 - v} width="32" height={v} rx="9" fill="var(--c-green)" /></g>)}
    <rect className="a-drop" x="118" y="104" width="32" height="60" rx="9" fill="var(--c-orange)" />
    <path className="a-draw" pathLength={1} style={{ animationDelay: "1s" }} d="M20 196H340" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
    <g className="a-pop" style={{ animationDelay: "1.7s" }}><rect x="204" y="28" width="126" height="34" rx="17" fill="var(--ink)" /><text x="267" y="50" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--page)">Still above safe</text></g>
  </g></svg>;
}

/** Investor: small stakes grow at different rates, and one shrinks. */
export function ReturnsArt() {
  const { ref, run, on } = useScene(), rows = [[70, 266, "blue"], [96, 178, "green"], [84, 46, "gray"]] as const;
  return <svg ref={ref} viewBox="0 0 360 300" aria-hidden className={cx(wide, on)}><g key={run}>
    {rows.map(([a, b, c], i) => <g key={c}><rect x="30" y={62 + i * 70} width="300" height="44" rx="14" fill="var(--c-orange)" fillOpacity=".14" /><rect className="a-wide" style={{ animationDelay: `${0.35 + i * 0.25}s` }} x="30" y={62 + i * 70} width={b} height="44" rx="14" fill={`var(--c-${c})`} /><path d={`M${30 + a} ${56 + i * 70}v56`} stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" /></g>)}
    <text x="100" y="42" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--ink)">You put in</text>
  </g></svg>;
}

/** Closing card: the three logo shapes slide together into the mark. */
/** The three pieces slide together once to make the logo. */
export function MarkArt({ className }: { className?: string }) {
  const { ref, run, on } = useScene(), from = ["110px", "-110px", "110px"];
  return <svg ref={ref} viewBox={LOGO.box} aria-hidden className={cx("overflow-visible", className, on)}><g key={run}>{LOGO.pieces.map(([fill, d], i) => <path key={fill} className="a-in" style={{ animationDelay: `${i * 90}ms`, ["--x" as string]: from[i] }} d={d} fill={fill} />)}</g></svg>;
}
