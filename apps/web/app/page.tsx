import { Icon, type IconName } from "@finxan/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { Amount } from "./money";
import { BASE } from "./site";
import { CURRENCIES } from "@finxan/engine";
import { Demo, ForWho, HeroPanel, Languages, Minis, Proof, Reveal, Story } from "./client";

const HERE = ["Your numbers, scenarios and reports", "Every calculation", "Linked spreadsheets, read in place", "Keys, kept in your system keychain"];
const OUT = ["Stripe, if you connect it: finxan asks for your payments", "An AI, if you connect one: it gets your numbers with names removed, after you agree"];
const NOW = "Available", SOON = "Coming soon";
const CONNECT: [string, [string, string, string][]][] = [
  ["Spreadsheets", [["Excel, OpenDocument or CSV file", "Updates when you save", NOW], ["Google Sheets", "Pick one sheet", SOON], ["Excel online", "Pick one workbook", SOON]]],
  ["Payments", [["Stripe", "Read-only key", NOW], ["Razorpay", "CSV import", NOW], ["Cashfree", "", SOON]]],
  ["AI assistants", [["Answers inside finxan", "Your API key from Claude, OpenAI, Gemini or Perplexity, or a local model. It can prepare changes for you to approve.", NOW], ["Claude desktop app", "Add-on, no API key", NOW], ["ChatGPT", "Copy a summary", NOW]]],
];
const SAFE: [IconName, string, string][] = [["shield", "No account, no tracking", "Install it and start. finxan has no server that holds your data."], ["card", "It can’t move money", "There’s no code in finxan that can charge, refund, pay out or transfer."], ["spark", "AI never does the maths", "finxan calculates. An AI explains, and can suggest changes that you approve."]];
const Safe = ({ tone, item: [icon, t, d] }: { tone: string; item: [IconName, string, string] }) => <div className={`panel ${tone} flex min-h-[220px] flex-col justify-between gap-8 p-6 sm:p-7`}><span className="grid size-11 place-items-center rounded-full bg-surface text-act"><Icon name={icon} size={22} /></span><div><h3 className="text-lg font-semibold">{t}</h3><p className="mt-1 text-soft">{d}</p></div></div>;
const TALK: [IconName, string, string][] = [["shield", "Your voice stays private", "It’s turned into words on your computer. Recordings are never saved."], ["check", "Answers you can check", "Each spoken answer comes with its numbers and their formulas."], ["spark", "No AI account needed", "finxan answers common questions itself. Connect an AI for the rest."]];
const FAQ = [["Which currencies can I use?", `${CURRENCIES.length} of them, including US dollars, euros, pounds, rupees and yen. finxan starts in dollars, and you can change it at any time. To convert numbers you already entered, you type the exchange rate you want to use.`], ["Can an AI change my numbers?", "Only if you connect one with your API key, and only after you approve. It prepares the changes, you see the old and new values and what they do to your results, and you can undo them."], ["Which languages can finxan speak?", "English in American and British accents, Hindi, Spanish, French, Italian, Brazilian Portuguese, Japanese and Mandarin Chinese. It listens and answers in all of them. Menus and pages are in English."], ["Do I need an account?", "No. Open finxan and start. There’s nothing to sign up for."], ["Does it work offline?", "Yes. Every calculation works with no internet. Only connections you turn on need it."], ["Does my ChatGPT or Claude plan work with finxan?", "You can add finxan to the Claude desktop app, or copy a summary into ChatGPT, without an API key. Getting answers inside finxan needs an API key, which is billed separately from a chat plan."], ["What happens if I lose my computer?", "Your data is only on that computer, so losing it means losing your data. finxan has no backup button yet, so include it in your computer’s own backup."], ["Will finxan tell me what to do?", "You set the goal, such as 18 months of cash, and finxan shows which option fits it best and what you’d give up. It never tells you to buy, sell or hold an investment. The choice stays yours."]];
const Eyebrow = ({ children }: { children: string }) => <p className="eyebrow">{children}</p>;
const H = ({ children, note }: { children: ReactNode; note?: string }) => <><h2 className="headline max-w-[22ch] text-[2rem] sm:text-5xl">{children}</h2>{note && <p className="mt-4 max-w-[56ch] text-lg text-soft">{note}</p>}</>;
const List = ({ icon, items }: { icon: IconName; items: string[] }) => <ul className="mt-5 space-y-3">{items.map((t) => <li key={t} className="flex gap-3"><Icon name={icon} className="mt-0.5 text-act" />{t}</li>)}</ul>;

export default function Home() {
  return <>
    <section className="hero"><div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-10 pt-10 pb-20 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-28">
      <div><h1 className="headline text-[clamp(2.4rem,5.2vw,4.4rem)]">See what a money decision does before you make it.</h1>
        <p className="mt-6 max-w-[44ch] text-lg text-soft">finxan is a private desktop app for founders, business owners and investors. Change one thing and see your cash, ownership and returns move.</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/download/" className="cta cta-main">Download<Icon name="next" /></Link><Link href="#try" className="cta cta-quiet">Try it here</Link></div><p className="mt-5 text-sm text-soft">Free during beta. No account needed.</p></div>
      <HeroPanel /></div>
    </section>

    <section className="wrap pt-20 sm:pt-28"><Reveal>
      <div className="grid gap-5 lg:grid-cols-[1fr_2fr] lg:grid-rows-[auto_1fr] lg:gap-x-14"><Eyebrow>About finxan</Eyebrow><p className="lg:col-start-2 lg:row-span-2 lg:row-start-1 text-2xl leading-snug font-medium text-balance sm:text-[2.1rem]">finxan shows what a money decision does to your cash, your ownership and your returns. <span className="text-soft">Try it as often as you like, then decide.</span></p><p className="max-w-[34ch] text-soft max-lg:max-w-[52ch]">It&rsquo;s a desktop app, so your numbers stay with you. Every result opens to show its formula.</p></div>
      <figure className="mt-12 sm:mt-14"><div className="panel h-[400px] sm:aspect-[1240/680] sm:h-auto"><img src={`${BASE}/photos/hills.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        <div className="shot">{(["light", "dark"] as const).map((t) => <img key={t} src={`${BASE}/app/founder-${t}.webp`} width={1320} height={800} loading="lazy" className={t} alt="The finxan app: when cash runs out, four what-if questions with their results, and sliders to try a change" />)}</div></div><figcaption className="mt-3 text-sm text-soft">The founder overview in finxan, with sample numbers.</figcaption></figure>
      <div className="mt-10 grid gap-8 border-y border-line py-8 lg:grid-cols-[1fr_2fr] lg:items-center lg:gap-14"><div className="flex items-center gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-good text-surface"><Icon name="check" size={22} /></span><p><span className="block font-semibold">You make the decision</span><span className="text-soft">Set your goal, and finxan shows which option fits it.</span></p></div>
        <dl className="stats">{[["8", "languages it speaks"], ["54", "different voices"], ["0", "accounts to create"], ["100%", "of the maths works offline"]].map(([n, d]) => <div key={d} className="flex flex-col-reverse justify-end"><dt className="mt-1.5 text-[15px] leading-snug font-medium">{d}</dt><dd className="headline text-[2.6rem]">{n}</dd></div>)}</dl></div></Reveal></section>

    <section className="wrap sec"><Reveal><div className="flex flex-col items-center text-center"><Eyebrow>Plan before you spend</Eyebrow><h2 className="headline mt-5 max-w-[16ch] text-[2.2rem] sm:text-[3.4rem]">Everything you need, in one place.</h2><Link href="#try" className="cta cta-quiet mt-8">Try it with sample numbers<Icon name="next" /></Link></div><div className="mt-10 space-y-4"><ForWho /><Minis /></div></Reveal></section>

    <section className="wrap sec"><Reveal><Eyebrow>Talk to your numbers</Eyebrow><div className="mt-5"><H note="finxan listens and answers on your computer, with no internet.">Ask out loud. Hear it in your language.</H></div>
      <div className="mt-9 grid gap-4 lg:grid-cols-[1.25fr_1fr]"><Languages /><div className="panel relative min-h-[400px]"><img src={`${BASE}/photos/seedling.webp`} alt="A seedling growing from a pile of coins" loading="lazy" className="absolute inset-0 size-full object-cover" /><div className="card absolute inset-x-4 top-4 !rounded-[18px] p-5"><p className="font-semibold">Hold fn and speak</p><p className="mt-1 text-sm text-soft">&ldquo;How long will my cash last?&rdquo; finxan listens, works it out and answers, all on your computer.</p></div></div></div>
      <ul className="panel t-green mt-4 grid gap-8 p-7 sm:p-9 md:grid-cols-3">{TALK.map(([icon, t, d]) => <li key={t}><span className="grid size-11 place-items-center rounded-full bg-surface text-good"><Icon name={icon} size={20} /></span><p className="mt-4 font-semibold">{t}</p><p className="mt-1 text-soft">{d}</p></li>)}</ul></Reveal></section>

    <section id="try" className="wrap -scroll-mt-16 sec"><Reveal><Eyebrow>Try it now</Eyebrow><div className="mt-5"><H note="This is the real calculator, running in your browser.">Start with the question you have.</H></div></Reveal><div className="mt-8"><Demo /></div></section>

    <section className="wrap sec"><Reveal><H note="The same startup, two choices. finxan shows what each one gives you and what it costs. You choose.">Raise <Amount v="20000000" />, or stay bootstrapped?</H><div className="mt-9"><Story /></div></Reveal></section>

    <section className="wrap sec"><Reveal><div className="flex flex-col items-center text-center"><Eyebrow>Private by design</Eyebrow><h2 className="headline mt-5 max-w-[18ch] text-[2.2rem] sm:text-[3.4rem]">What stays on your computer.</h2><Link className="link mt-5" href="/security/">How finxan protects your data</Link></div>
      <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="panel t-blue p-6 sm:p-8 md:col-span-2"><h3 className="text-xl font-semibold">Stays with you</h3><List icon="check" items={HERE} /></div>
        <div className="panel relative min-h-[260px]"><img src={`${BASE}/photos/bakery.webp`} alt="Bread on the shelves of a small bakery" loading="lazy" className="absolute inset-0 size-full object-cover" /></div>
        <Safe tone="t-orange" item={SAFE[1]!} />
        <Safe tone="t-green" item={SAFE[0]!} /><Safe tone="t-blue" item={SAFE[2]!} />
        <div className="card !rounded-[24px] p-6 sm:p-8 md:col-span-2"><h3 className="text-xl font-semibold">Leaves only if you choose</h3><List icon="next" items={OUT} /></div>
      </div></Reveal></section>

    <section className="wrap sec"><Reveal><H note="Everything works with numbers you type in yourself.">Connect what you use, or nothing at all.</H>
      <div className="mt-9 grid gap-4 lg:grid-cols-3">{CONNECT.map(([t, list]) => <div key={t} className="card !rounded-[24px] p-6"><h3 className="text-lg font-semibold">{t}</h3><ul className="mt-3 divide-y divide-line">{list.map(([n, d, s]) => <li key={n} className={n === "Answers inside finxan" ? "t-orange -mx-3 my-2 flex items-start justify-between gap-4 rounded-[14px] !border !border-corange px-3 py-3.5" : "flex items-center justify-between gap-4 py-3.5"}><span><span className="block font-medium">{n}</span>{d && <span className="text-sm text-soft">{d}</span>}</span><span className={`flex shrink-0 items-center gap-1.5 text-sm font-medium ${s === NOW ? "text-good" : "text-soft"}`}>{s === NOW && <Icon name="check" size={16} />}{s}</span></li>)}</ul></div>)}</div></Reveal></section>

    <section className="wrap sec"><Reveal className="grid items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14"><div><H note="Select a result to see the formula, the numbers that went in and what it assumes.">Every number shows its working.</H></div><div className="card !rounded-[24px] p-6 sm:p-8"><Proof /></div></Reveal></section>

    <section className="wrap grid gap-10 sec lg:grid-cols-[1fr_1.4fr]"><div><H note="All three dashboards, every calculation and PDF reports are included. You don’t need a card.">Free during beta.</H><p className="mt-5"><Link className="link" href="/pricing/">See pricing</Link></p></div><div className="border-t border-line">{FAQ.map(([q, a]) => <details key={q} className="group border-b border-line"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<Icon name="plus" className="shrink-0 transition-transform group-open:rotate-45" /></summary><p className="max-w-[62ch] pb-6 text-soft">{a}</p></details>)}</div></section>

    <section className="wrap sec"><div className="panel relative grid min-h-[440px] content-end p-7 sm:p-12"><img src={`${BASE}/photos/office.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /><div className="card relative max-w-[640px] !rounded-[24px] p-7 sm:p-10"><h2 className="headline max-w-[18ch] text-[2rem] sm:text-5xl">Have a money decision to make this week?</h2><Link href="/download/" className="cta cta-main mt-8">Download<Icon name="next" /></Link></div></div></section>
  </>;
}
