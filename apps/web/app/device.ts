import type { OS, Phone } from "./site";

export type Device = { os: OS | Phone | null; linux?: "deb" | "rpm" };
export const NONE: Device = { os: null };
/** Reads the system from what the browser already says about itself. Nothing is sent anywhere. */
export function readDevice(ua: string, touch = 0): Device {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1)) return { os: "iphone" }; // An iPad says it is a Mac.
  if (/Android/i.test(ua)) return { os: "android" };
  if (/CrOS/i.test(ua)) return NONE;
  if (/Mac/i.test(ua)) return { os: "mac" };
  if (/Win/i.test(ua)) return { os: "windows" };
  return /Linux|X11/i.test(ua) ? { os: "linux", linux: /Ubuntu|Debian|Mint/i.test(ua) ? "deb" : /Fedora|Red ?Hat|SUSE/i.test(ua) ? "rpm" : undefined } : NONE;
}
