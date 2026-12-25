import { Demo } from "../client";
export const metadata = { title: "Demo", description: "Try finxan in your browser with sample numbers or your own." };
export default function Page() { return <div className="wrap py-10"><h1 className="sr-only">Demo</h1><p className="mb-6 rounded-md bg-warn-wash px-4 py-2.5 text-sm"><strong>Sample data.</strong> These numbers are invented. Change anything, and select a result to see its formula.</p><Demo /></div>; }
