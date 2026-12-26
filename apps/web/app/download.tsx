"use client";
import { Icon, Choice, cx } from "@finxan/ui";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { NONE, readDevice, type Device } from "./device";
import { current, follow, install, offer } from "./install";
import { BASE, RELEASE, SIGNED, filesFor, type Installer, type OS, type Phone } from "./site";

const isPhone = (os: string | null): os is Phone => os === "iphone" || os === "android";

let found: Device | undefined;
export const useDevice = () => useSyncExternalStore(() => () => {}, () => (found ??= readDevice(navigator.userAgent, navigator.maxTouchPoints)), () => NONE);
const useInstall = () => { const d = useDevice(); useEffect(() => { if (d.os === "android") offer(); }, [d]); return useSyncExternalStore(follow, current, () => "no" as const); };
const best = (d: Device, os = d.os): Installer | undefined => { if (!os || isPhone(os)) return; const all = filesFor(os); return (os === "linux" && d.linux && all.find((f) => f.kind === d.linux)) || all[0]; };
const started = new Set<() => void>(); let saved: string | null = null;
const mark = (url: string | null) => { saved = url; started.forEach((f) => f()); };
const useSaved = () => useSyncExternalStore((f) => { started.add(f); return () => started.delete(f); }, () => saved, () => null);
const save = (url: string) => { mark(url); const a = document.createElement("a"); a.href = url; a.download = ""; document.body.append(a); a.click(); a.remove(); };

const NAMES: Record<OS | Phone, [string, string]> = { iphone: ["iPhone", "iPhone and iPad"], android: ["Android", "Android phones and tablets"], mac: ["Mac", "macOS 13.4 or later, on a Mac with Apple silicon (M1 or newer)"], windows: ["Windows", "Windows 10 or later, 64-bit"], linux: ["Linux", "64-bit Intel or AMD, Ubuntu 24.04 or newer, or another system from 2024 or later"] };
const FILE: Record<Installer["kind"], [string, string]> = { dmg: [".dmg", "Mac disk image"], exe: [".exe", "Installer for most people"], msi: [".msi", "For company-managed computers"], appimage: [".AppImage", "Runs on most systems, nothing to install"], deb: [".deb", "Ubuntu, Debian and Mint"], rpm: [".rpm", "Fedora and openSUSE"] };
const size = (n: number) => `${Math.round(n / 1e6)} MB`;

/** Downloads the right file for this computer in one click, then shows how to install it. Android opens its install box, and an iPhone goes straight to its guide. */
export function DownloadButton({ className, icon, name, quiet }: { className?: string; icon?: boolean; name?: boolean; quiet?: boolean }) {
  const d = useDevice(), file = best(d), ready = useInstall();
  const tap = (e: MouseEvent) => { if (file) return save(file.url); if (ready === "ready") { e.preventDefault(); void install(); } else if (isPhone(d.os) && ready === "no") { e.preventDefault(); location.assign(`${BASE}/phone/`); } };
  return <Link href="/download/" onClick={tap} className={cx("cta", quiet ? "cta-quiet" : "cta-main", className)}>Download{name && d.os && ` for ${NAMES[d.os][0]}`}{icon && <Icon name="next" />}</Link>;
}

const STEPS: Record<OS, [string, string][]> = {
  mac: [["Open the download", "Double-click the finxan file in your Downloads folder."], ["Drag it to Applications", "Drop the finxan icon on the Applications folder."], ["Open finxan", SIGNED.mac ? "Your Mac asks once if you want to open it. Choose Open." : "Open it from Applications. The first time, your Mac will stop it. The next part shows how to allow it."]],
  windows: [["Open the download", "Double-click the finxan installer in your Downloads folder."], ["Follow the installer", SIGNED.windows ? "Choose Next, then Install. It doesn’t need an administrator." : "If Windows shows a blue warning, choose More info, then Run anyway. Then choose Next and Install."], ["Open finxan", "Find it in the Start menu."]],
  linux: [["Open the download", "It’s in your Downloads folder."], ["Install it", "Open a .deb or .rpm with your software app. For the AppImage, open its Properties and allow it to run as a program."], ["Open finxan", "Find it in your apps, or double-click the AppImage."]],
};
const WARN: Partial<Record<OS, ReactNode>> = {
  mac: !SIGNED.mac && <><h2 className="text-xl font-semibold">The first time you open it</h2><p className="mt-2 text-soft">Your Mac will say it can&rsquo;t check finxan, because this beta isn&rsquo;t registered with Apple yet. To allow it:</p><ol className="mt-3 list-decimal space-y-1.5 pl-5"><li>Close the message.</li><li>Open System Settings, then Privacy &amp; Security.</li><li>Scroll to the message about finxan and choose Open Anyway.</li></ol><p className="mt-3 text-soft">You only do this once. Only do it for a file you downloaded from this page.</p></>,
  windows: !SIGNED.windows && <><h2 className="text-xl font-semibold">Why Windows may warn you</h2><p className="mt-2 text-soft">This beta doesn&rsquo;t have a paid Windows certificate yet, so Windows doesn&rsquo;t know who made it. Only continue with a file you downloaded from this page.</p></>,
};

function PhoneFacts() {
  const list = (title: string, items: string[]) => <div className="card p-6 sm:p-7"><h2 className="text-xl font-semibold">{title}</h2><ul className="mt-3 list-disc space-y-1.5 pl-5 text-soft">{items.map((t) => <li key={t}>{t}</li>)}</ul></div>;
  return <><div className="mt-4 grid gap-4 md:grid-cols-2">{list("On your phone", ["All three dashboards, with every formula", "Scenarios, answers from finxan and PDF reports", "CSV import"])}{list("Only on a computer", ["Talking and listening", "Linked Excel files and Stripe", "Claude, OpenAI and other AI answers inside finxan"])}</div><p className="mt-5 max-w-[68ch] text-soft">finxan isn&rsquo;t in the App Store or Google Play yet, so it installs from your browser. Your phone and computer keep separate numbers for now.</p></>;
}

export function Downloads() {
  const d = useDevice(), last = useSaved(), adding = useInstall(), [pick, setPick] = useState<OS | Phone | null>(null), os = pick ?? d.os ?? "mac", files = isPhone(os) ? [] : filesFor(os), main = best(d, os), rest = files.filter((f) => f !== main), begun = files.find((f) => f.url === last);
  const [ready, setReady] = useState(false), away = ready && d === NONE && !pick; useEffect(() => setReady(true), []);
  const link = (f: Installer) => ({ href: f.url, download: "", onClick: () => mark(f.url) });
  return <div><div className="panel t-orange p-7 sm:p-10"><h1 className="headline text-4xl sm:text-6xl">{away ? "Choose your device" : isPhone(os) ? (adding === "done" && os === d.os ? "finxan is on its way" : `finxan for ${NAMES[os][0]}`) : begun ? "Your download has started" : `Download finxan for ${NAMES[os][0]}`}</h1>
      <p className="mt-4 max-w-[60ch] text-soft" role="status">{away ? "finxan runs on Mac, Windows, Linux, iPhone and Android. You can also try the demo here." : isPhone(os) ? (os === d.os ? adding === "done" ? "Your phone is adding it. Open it from your home screen or app list." : "Add it to your home screen in under a minute. It opens like any other app, works offline and keeps your numbers on your phone." : <>Open this page on your {os === "iphone" ? "iPhone or iPad" : "Android phone"} and choose Download. It adds finxan to the home screen, where it works offline.</>) : begun ? <>If nothing happened, <a {...link(begun)} className="font-semibold text-act underline underline-offset-4">download it again</a>. It&rsquo;s {size(begun.size)}, so it can take a few minutes.</> : <>{NAMES[os][1]}. Free during beta, with no account.</>}</p>
      {away ? <Link href="/demo/" className="cta cta-main mt-8">Try the demo<Icon name="next" /></Link> : isPhone(os) ? os === d.os && (adding === "done" ? null : adding === "ready" ? <button type="button" onClick={() => void install()} className="cta cta-main mt-8">Install finxan</button> : <a href={`${BASE}/phone/`} className="cta cta-main mt-8">Get finxan for {NAMES[os][0]}<Icon name="next" /></a>) : main ? !begun && <a {...link(main)} className="cta cta-main mt-8">Download for {NAMES[os][0]}<span className="font-normal opacity-90">{FILE[main.kind][0]}, {size(main.size)}</span></a>
        : <div className="mt-8 max-w-[56ch] rounded-lg bg-surface p-5"><p className="font-semibold">Coming soon</p><p className="mt-1 text-soft">The {NAMES[os][0]} installer isn&rsquo;t published yet. The demo runs the same calculations in your browser today.</p><Link href="/demo/" className="cta cta-main mt-4">Try the demo<Icon name="next" /></Link></div>}
      <div className="mt-7"><Choice label={away ? "Get finxan for" : "Other devices"} value={(away ? null : os) as OS} onChange={setPick} options={(["mac", "windows", "linux", "iphone", "android"] as const).map((o) => [o, NAMES[o][0]])} /></div></div>
    {isPhone(os) && !away && <PhoneFacts />}
    {!away && !isPhone(os) && <>{rest.length > 0 && <><h2 className="headline mt-14 text-3xl">Other files for {NAMES[os][0]}</h2><ul className="mt-5 divide-y divide-line border-y border-line">{rest.map((f) => <li key={f.kind} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4"><span><span className="font-semibold">{FILE[f.kind][0]}</span><span className="ml-3 text-soft">{FILE[f.kind][1]}</span></span><a {...link(f)} className="font-semibold text-act underline underline-offset-4">Download, {size(f.size)}</a></li>)}</ul></>}
    <h2 className="headline mt-14 text-3xl">How to install it</h2><ol className="mt-6 grid gap-4 md:grid-cols-3">{STEPS[os].map(([t, x], i) => <li key={t} className="card p-6"><span className="display text-3xl font-bold text-act">{i + 1}</span><p className="mt-3 font-semibold">{t}</p><p className="mt-1 text-soft">{x}</p></li>)}</ol>
    {WARN[os] && <div className="card mt-4 max-w-none p-6">{WARN[os]}</div>}
    {files.some((f) => f.sha256) && <details className="mt-6"><summary className="cursor-pointer font-semibold">Check your download</summary><p className="mt-2 text-soft">Version {RELEASE.version}. Each file&rsquo;s SHA-256 fingerprint:</p><dl className="mt-3 space-y-3 text-sm">{files.map((f) => f.sha256 && <div key={f.kind}><dt className="font-semibold">{FILE[f.kind][0]}</dt><dd className="num break-all text-soft">{f.sha256}</dd></div>)}</dl></details>}</>}</div>;
}
