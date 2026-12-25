import type { NextConfig } from "next";

/** A fully static site: no server, no database, no accounts. */
const config: NextConfig = { output: "export", transpilePackages: ["@finxan/engine", "@finxan/ui"], trailingSlash: true, devIndicators: false };
export default config;
