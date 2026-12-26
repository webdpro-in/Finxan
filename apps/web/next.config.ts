import type { NextConfig } from "next";

/** Set when the site lives in a folder, such as /Finxan on GitHub Pages. */
const basePath = process.env.NEXT_PUBLIC_BASE || undefined;
/** A fully static site: no server, no database, no accounts. */
const config: NextConfig = { output: "export", basePath, transpilePackages: ["@finxan/connect", "@finxan/engine", "@finxan/ui"], trailingSlash: true, devIndicators: false };
export default config;
