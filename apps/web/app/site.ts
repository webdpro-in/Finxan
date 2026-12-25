/** Fill in a download address only after a signed installer has really been published there. */
export const RELEASE = {
  version: "0.1.0",
  downloads: { mac: null, windows: null, linux: null } as Record<"mac" | "windows" | "linux", string | null>,
};
export const NAV = [["/demo/", "Demo"], ["/security/", "Security"], ["/pricing/", "Pricing"], ["/docs/", "Docs"]] as const;
