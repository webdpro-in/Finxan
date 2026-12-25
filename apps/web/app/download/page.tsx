import { Downloads } from "../client";
export const metadata = { title: "Download" };
export default function Page() { return <div className="wrap max-w-3xl py-16"><h1 className="text-4xl font-semibold tracking-tight">Download finxan</h1><p className="mt-3 mb-8 text-soft">Free during beta. No account needed.</p><Downloads /><div className="prose mt-4"><h2>Updates</h2><p>finxan checks for a new version when it opens. Updates are signed, and nothing installs until you agree. Your data is backed up before its format changes.</p></div></div>; }
