import { Downloads } from "../client";
export const metadata = { title: "Download" };
export default function Page() { return <div className="wrap max-w-5xl pt-6"><Downloads /><div className="prose mt-4"><h2>Size</h2><p className="max-w-[68ch]">The voices and speech recognition are built in, so talking works without the internet. They take about 300 MB.</p><h2>Updates</h2><p className="max-w-[68ch]">finxan checks for a new version when it opens. Updates are signed, and nothing installs until you agree. Your data is backed up before its format changes.</p></div></div>; }
