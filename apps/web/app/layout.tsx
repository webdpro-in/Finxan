import { Logo } from "@finxan/ui";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";
import { Header } from "./header";
import { NAV } from "./site";

export const metadata: Metadata = { title: { default: "finxan: see what a money decision does before you make it", template: "%s | finxan" }, description: "A private desktop app that shows founders, business owners and investors what a money decision does to runway, cash, ownership and returns." };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'" }} /></head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-raised focus:p-3">Skip to content</a>
        <Header />
        <main id="main" className="flex-1 pt-[72px]">{children}</main>
        <footer className="wrap mt-24 mb-4"><div className="card !rounded-[28px] p-8 sm:p-10"><div className="flex flex-wrap items-start justify-between gap-8"><div className="max-w-[44ch]"><p className="display flex items-center gap-2.5 text-xl font-bold"><Logo size={28} />finxan</p><p className="mt-4 text-sm text-soft">finxan shows results from the numbers you give it. It is not financial, tax or investment advice.</p></div><nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-3 text-[15px]">{[...NAV, ["/download/", "Download"], ["/changelog/", "Changelog"]].map(([h, t]) => <Link key={h} href={h!} className="text-soft hover:text-ink">{t}</Link>)}</nav></div></div></footer>
      </body>
    </html>
  );
}
