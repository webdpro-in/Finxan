/** Files in /public need this in front when the site lives in a folder. */
export const BASE = process.env.NEXT_PUBLIC_BASE ?? "";

export type OS = "mac" | "windows" | "linux";
/** Phones get the version that is added to the home screen, from /phone/. */
export type Phone = "iphone" | "android";
export type Installer = { kind: "dmg" | "exe" | "msi" | "deb" | "rpm" | "appimage"; url: string; size: number; sha256?: string };
/** The published release, looked up on GitHub when the site is built (scripts/release.mjs). Empty until one is really published. */
export const RELEASE = JSON.parse(process.env.NEXT_PUBLIC_RELEASE || '{"version":null,"files":[]}') as { version: string | null; files: Installer[] };
/** Turn these on once the installers carry a paid certificate. Until then the page explains the warning people will see. */
export const SIGNED = { mac: false, windows: false };

/** The files for each system, the best choice for most people first. */
export const KINDS: Record<OS, Installer["kind"][]> = { mac: ["dmg"], windows: ["exe", "msi"], linux: ["appimage", "deb", "rpm"] };
export const filesFor = (os: OS) => KINDS[os].flatMap((k) => RELEASE.files.filter((f) => f.kind === k));

export const NAV = [["/demo/", "Product"], ["/security/", "Security"], ["/pricing/", "Pricing"], ["/docs/", "Docs"]] as const;
