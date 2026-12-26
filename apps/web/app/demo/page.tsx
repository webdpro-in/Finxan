import { Icon } from "@finxan/ui";
import Link from "next/link";
import { Demo } from "../client";
export const metadata = { title: "Product", description: "Try finxan in your browser with sample numbers or your own." };
export default function Page() { return <div className="wrap pt-10"><h1 className="headline max-w-[16ch] text-4xl sm:text-6xl">Try a decision right here.</h1><p className="mt-4 mb-9 max-w-[52ch] text-lg text-soft">The same calculations as the desktop app. Nothing you type leaves this browser tab.</p><Demo full /><div className="panel t-green mt-4 flex flex-wrap items-center justify-between gap-6 p-8 sm:p-10"><div><h2 className="headline text-3xl">Want to save your work?</h2><p className="mt-2 max-w-[50ch] text-soft">The desktop app keeps your plans, imports payments and makes PDF reports.</p></div><Link href="/download/" className="cta cta-main">Download<Icon name="next" /></Link></div></div>; }
