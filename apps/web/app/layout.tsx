import { Logo } from "@finxan/ui";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { ThemeButton } from "./client";
import { NAV } from "./site";

export const metadata: Metadata = { title: { default: "finxan: see what a money decision does before you make it", template: "%s | finxan" }, description: "A private desktop app that shows founders, business owners and investors what a money decision does to runway, cash, ownership and returns." };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')" }} /></head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:p-3">Skip to content</a>
        <header className="sticky top-0 z-40 border-b border-line bg-surface"><div className="wrap flex h-16 items-center gap-6 max-sm:gap-3">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold"><Logo size={26} />finxan</Link>
          <nav aria-label="Main" className="flex flex-1 gap-1 text-[15px] max-md:hidden">{NAV.map(([h, t]) => <Link key={h} href={h} className="rounded-md px-3 py-1.5 text-soft hover:bg-sunken hover:text-ink">{t}</Link>)}</nav>
          <div className="ml-auto flex items-center gap-2"><ThemeButton /><Link href="/download/" className="cta cta-main !h-9 !px-4 text-sm">Download</Link></div></div></header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line bg-surface"><div className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-sm text-soft"><p className="max-w-[52ch]">finxan shows results from the numbers you give it. It is not financial, tax or investment advice.</p><nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">{[...NAV, ["/download/", "Download"], ["/changelog/", "Changelog"]].map(([h, t]) => <Link key={h} href={h!} className="hover:text-ink">{t}</Link>)}</nav></div></footer>
      </body>
    </html>
  );
}
