"use client";
import { Icon, cx } from "@finxan/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MarkArt } from "./art";
import { DownloadButton } from "./download";
import { CurrencyPick } from "./money";
import { NAV } from "./site";

function ThemeButton() {
  const flip = () => { const r = document.documentElement, t = r.dataset.theme === "dark" ? "light" : "dark"; r.dataset.theme = t; localStorage.setItem("theme", t); };
  return <button type="button" onClick={flip} aria-label="Switch between light and dark" className="grid size-10 place-items-center rounded-full text-soft hover:bg-sunken hover:text-ink"><Icon name="moon" className="in-data-[theme=dark]:hidden" /><Icon name="sun" className="hidden in-data-[theme=dark]:block" /></button>;
}

export function Header() {
  const path = usePathname(), menu = useRef<HTMLDialogElement>(null), [small, setSmall] = useState(false), [past, setPast] = useState(false), [away, setAway] = useState(false), sky = path === "/" && !past;
  useEffect(() => {
    let last = window.scrollY;
    // In the opening scene the bar leaves on the way down and returns on the way up. From the next section on it stays.
    const f = () => { const y = window.scrollY, h = document.querySelector<HTMLElement>(".fly"), way = h ? h.offsetHeight - innerHeight : 0; setSmall(y > 8); setPast(!!h && y > way * 0.97); if (y <= 8 || y >= way - 2) setAway(false); else if (Math.abs(y - last) > 4) setAway(y > last); else return; last = y; };
    f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f);
  }, [path]);
  useEffect(() => { menu.current?.close(); }, [path]);
  const brand = <Link href="/" className="display flex items-center gap-2.5 text-lg font-bold"><MarkArt className="size-7" />finxan</Link>;
  return <>
    <header data-sky={sky || undefined} className={cx("fixed inset-x-0 top-0 z-40 border-b text-ink transition-[translate,background-color,border-color] duration-300 focus-within:translate-y-0 motion-reduce:transition-none", away && "-translate-y-full", small && !sky ? "border-line bg-page" : "border-transparent")}><div className="wrap flex h-[72px] items-center gap-4">{brand}
      <nav aria-label="Main" className="ml-8 flex gap-1 text-[15px] max-md:hidden">{NAV.map(([h, t]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined} className="px-3 py-2 text-soft underline-offset-8 hover:text-ink aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:underline">{t}</Link>)}</nav>
      <div className="ml-auto flex items-center gap-1"><CurrencyPick className="mr-1 max-md:hidden" /><ThemeButton /><DownloadButton className="!h-10 !px-5 text-sm" /><button type="button" aria-label="Open menu" onClick={() => menu.current?.showModal()} className="grid size-10 place-items-center rounded-full hover:bg-sunken md:hidden"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M3 7h14M3 13h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button></div></div></header>
    <dialog ref={menu} aria-label="Menu" className="m-0 h-dvh max-h-none w-full max-w-none bg-page p-6 text-ink"><div className="flex items-center justify-between">{brand}<button type="button" aria-label="Close menu" onClick={() => menu.current?.close()} className="grid size-11 place-items-center rounded-full border border-edge"><Icon name="close" /></button></div><nav aria-label="Menu" className="mt-12 grid gap-2">{[["/", "Home"], ...NAV, ["/download/", "Download"]].map(([h, t]) => <Link key={h} href={h!} onClick={() => menu.current?.close()} className="headline border-b border-line py-4 text-4xl">{t}</Link>)}</nav><CurrencyPick label="Show amounts in" className="mt-8" /></dialog>
  </>;
}
