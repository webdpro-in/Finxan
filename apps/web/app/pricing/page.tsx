import { Icon } from "@finxan/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { DownloadButton } from "../download";
export const metadata = { title: "Pricing" };

/** Free lists only what works today. Pro lists only what isn't built yet, and stays marked as planned until it is. */
const FREE: [string, string][] = [
  ["Founders", "Runway, hiring, one funding round, dilution, option pool and a simple exit estimate"],
  ["Business owners", "Cash flow, profit, break-even, loans, pricing and \u201cCan I afford this?\u201d"],
  ["Investors", "Holdings, MOIC, IRR, cash returned and exit scenarios"],
  ["Everyone", "Saved scenarios, PDF reports, 150+ currencies and the phone version"],
];
const PRO: [string, string][] = [
  ["Founders", "Full cap table, several funding rounds, SAFEs, vesting and exit waterfalls"],
  ["Business owners", "EBITDA, working capital, debt ratios, payment holidays and cost-cutting plans"],
  ["Investors", "TVPI, RVPI, returns after fees, loss ratio and fund results"],
  ["Everyone", "Company valuation, sensitivity analysis and Monte Carlo simulation"],
];
const ALL: [string, now: string[], planned: string[]][] = [
  ["For founders", ["Net burn, runway and cash-out date", "Effect of each hire on runway", "One priced round, with pre-money and post-money valuation", "Dilution for founders and existing investors", "Option pool size", "Simple exit estimate, before preferences and costs"],
    ["Cap table with share counts and share classes", "Share price and fully diluted ownership", "Several rounds, including bridge, up, flat and down rounds", "Cumulative dilution and anti-dilution protection", "SAFEs and convertible notes, with caps and discounts", "Option grants, vesting, cliffs and exercise", "Liquidation preferences and exit waterfall", "Founder and investor share sales", "MRR, ARR, CAC and LTV"]],
  ["For business owners", ["Cash flow for the next 12 months, with the lowest point", "Profit and margin", "Break-even sales", "Loan payments, total interest and schedule", "Price changes and the sales needed to match them", "\u201cCan I afford this?\u201d for a hire, a loan or a purchase"],
    ["Gross margin, operating expenses and EBITDA", "Working capital", "Debt-to-equity and debt coverage ratios", "Payment holidays and balloon payments", "Cost reduction plans", "Payback period and return on capital"]],
  ["For investors", ["Holdings, with estimated and received money kept apart", "MOIC and IRR for each holding and the portfolio", "Cash returned (DPI)", "Exit scenarios with future dilution and losses", "The exit value needed to reach a target"],
    ["TVPI and RVPI", "Net MOIC after fees and expenses", "Paper gains and loss ratio", "Payout by share class at exit", "Fund-level returns"]],
  ["For everyone", ["The formula and working behind every result", "Saved scenarios, compared side by side", "PDF reports and CSV import", "150+ currencies", "Phone version that works offline"],
    ["Revenue, ARR and EBITDA multiples", "Discounted cash flow, NPV and WACC", "Sensitivity analysis and weighted scenarios", "Monte Carlo simulation", "Full history of ownership changes"]],
];

function Plan({ tone, name, tag, price, note, rows, button }: { tone: string; name: string; tag: string; price: string; note: string; rows: [string, string][]; button: ReactNode }) {
  return <section aria-labelledby={name} className={`panel flex flex-col p-7 sm:p-9 ${tone}`}><div className="flex items-center justify-between gap-3"><h2 id={name} className="text-xl font-semibold">{name}</h2><span className="rounded-full bg-surface px-3 py-1 text-sm font-medium">{tag}</span></div>
    <p className="headline mt-5 text-4xl sm:text-5xl">{price}</p><p className="mt-3 text-soft md:min-h-12">{note}</p>
    <dl className="mt-6 mb-8 space-y-4">{rows.map(([who, what]) => <div key={who}><dt className="font-semibold">{who}</dt><dd className="mt-0.5 text-soft">{what}</dd></div>)}</dl><div className="mt-auto">{button}</div></section>;
}

export default function Page() {
  const mark = (on: boolean, planned?: boolean) => on ? <span className={planned ? "text-sm text-soft" : "inline-flex text-act"}>{planned ? "Planned" : <><Icon name="check" size={20} /><span className="sr-only">Included</span></>}</span> : <span className="text-soft"><span aria-hidden>&ndash;</span><span className="sr-only">Not included</span></span>;
  return <div className="wrap max-w-5xl pt-10"><h1 className="headline max-w-[16ch] text-4xl sm:text-6xl">Free for everyday decisions</h1><p className="mt-4 max-w-[58ch] text-lg text-soft">Everything finxan does today is free, for founders, business owners and investors. Pro will add deeper tools for bigger decisions.</p>
    <div className="mt-9 grid gap-4 md:grid-cols-2">
      <Plan tone="t-blue" name="Free" tag="Available now" price="$0" note="No card and no account." rows={FREE} button={<div className="flex flex-wrap gap-3"><DownloadButton name /><Link href="/demo/" className="cta cta-quiet">Try the demo</Link></div>} />
      <Plan tone="t-orange" name="Pro" tag="Coming soon" price="Price at launch" note="Everything in Free, plus the tools below. You can’t buy it yet." rows={PRO} button={<a href="#all" className="cta cta-quiet">See what&rsquo;s planned</a>} />
    </div>
    <section id="all" className="mt-16 scroll-mt-24"><h2 className="headline text-3xl sm:text-4xl">Every feature</h2><p className="mt-3 max-w-[60ch] text-soft">Planned features aren&rsquo;t built yet, and the list may change.</p>
      <div className="mt-6 space-y-3">{ALL.map(([who, now, planned], i) => <details key={who} open={i === 0} className="card group px-5 sm:px-7"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 [&::-webkit-details-marker]:hidden"><h3 className="text-lg font-semibold">{who}</h3><span className="flex items-center gap-3 text-sm text-soft">{now.length} available, {planned.length} planned<Icon name="chevron" className="transition-transform group-open:rotate-180" /></span></summary>
        <table className="mb-5 w-full text-left"><thead><tr className="border-b border-line text-sm"><th scope="col" className="py-2 font-medium text-soft">Feature</th><th scope="col" className="w-16 py-2 text-center font-semibold sm:w-28">Free</th><th scope="col" className="w-20 py-2 text-center font-semibold sm:w-28">Pro</th></tr></thead>
          <tbody>{now.map((t) => <tr key={t} className="border-b border-line last:border-0"><th scope="row" className="py-3 pr-3 font-normal">{t}</th><td className="text-center">{mark(true)}</td><td className="text-center">{mark(true)}</td></tr>)}{planned.map((t) => <tr key={t} className="border-b border-line last:border-0"><th scope="row" className="py-3 pr-3 font-normal">{t}</th><td className="text-center">{mark(false)}</td><td className="text-center">{mark(true, true)}</td></tr>)}</tbody></table></details>)}</div></section>
    <div className="prose mt-6"><h2>What could cost you money today?</h2><p className="max-w-[68ch]">Only services you choose to connect. If you add an AI such as Claude or OpenAI, that company bills your own account for each question. Running a model on your computer with Ollama has no per-question charge.</p></div></div>;
}
