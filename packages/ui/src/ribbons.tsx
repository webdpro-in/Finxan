"use client";
import { useId } from "react";

/** The brand ribbons, redrawn as vector art. Decoration only: never placed behind text. */
export function Ribbons({ className }: { className?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const g = (n: string, a: string, b: string) => <linearGradient id={`${id}${n}`} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>;
  const end = "L1344 756L1344 0Z", low = "L1344 756Z";
  return (
    <svg viewBox="430 0 914 756" preserveAspectRatio="xMaxYMax slice" aria-hidden className={className}>
      <defs>{g("o", "#f6a04d", "#f07a1f")}{g("b", "#4bb0df", "#2477bd")}{g("d", "#2b90c6", "#1f69ad")}{g("l", "#a4d06f", "#62a93d")}{g("g", "#6eb147", "#4d9630")}</defs>
      <path fill="#ed8629" opacity=".22" d={`M1060 0C980 90 1010 190 960 270C900 370 760 370 680 470C590 590 620 660 430 756${end}`} />
      <path fill="#ed8629" opacity=".38" d={`M1135 0C1050 80 1100 200 1050 280C980 390 800 370 700 500C640 580 640 680 575 756${end}`} />
      <path fill={`url(#${id}o)`} d={`M1220 0C1120 90 1120 210 1085 280C1010 410 850 400 745 500C680 570 650 650 625 756${end}`} />
      <path fill={`url(#${id}b)`} d={`M1344 108C1230 140 1190 230 1160 320C1110 450 990 470 880 500C750 540 650 620 625 756${low}`} />
      <path fill={`url(#${id}d)`} d={`M1344 210C1230 250 1210 330 1180 400C1130 500 1000 530 900 545C790 570 740 640 720 756${low}`} />
      <path fill={`url(#${id}l)`} d={`M1344 330C1240 350 1220 430 1170 500C1110 580 1000 590 930 610C850 640 815 690 805 756${low}`} />
      <path fill={`url(#${id}g)`} d={`M1344 440C1270 470 1260 540 1200 590C1120 640 1050 620 1000 670C970 700 955 730 950 756${low}`} />
      <g fill="none" stroke="#fff" strokeWidth="2" opacity=".55"><path d="M1220 0C1120 90 1120 210 1085 280C1010 410 850 400 745 500C680 570 650 650 625 756" /><path d="M1344 210C1230 250 1210 330 1180 400C1130 500 1000 530 900 545C790 570 740 640 720 756" /><path d="M1344 440C1270 470 1260 540 1200 590C1120 640 1050 620 1000 670C970 700 955 730 950 756" /></g>
    </svg>
  );
}
