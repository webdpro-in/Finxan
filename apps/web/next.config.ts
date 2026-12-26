import type { NextConfig } from "next";
import { installers } from "./scripts/release.mjs";

/** Set when the site lives in a folder, such as /Finxan on GitHub Pages. */
const basePath = process.env.NEXT_PUBLIC_BASE || undefined;
/** A fully static site: no server, no database, no accounts. */
const config: NextConfig = { output: "export", basePath, transpilePackages: ["@finxan/connect", "@finxan/engine", "@finxan/ui"], trailingSlash: true, devIndicators: false };

/** GitHub Actions passes the published installers in. Vercel doesn't, so they are looked up here. */
export default async (): Promise<NextConfig> => {
  if (process.env.NEXT_PUBLIC_RELEASE || !process.env.VERCEL) return config;
  const repo = "webdpro-in/Finxan", r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { "user-agent": "finxan-site-build" } });
  // 404 means nothing is published yet. Any other failure stops the build, so the live site keeps its downloads.
  if (!r.ok && r.status !== 404) throw new Error(`GitHub answered ${r.status} when asked for the installers`);
  return { ...config, env: { NEXT_PUBLIC_RELEASE: JSON.stringify(installers(r.ok ? await r.json() : null, repo)) } };
};
