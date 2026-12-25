import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  timeout: 20_000,
  use: { baseURL: "http://localhost:5199", viewport: { width: 1440, height: 950 }, locale: "en-IN" },
  webServer: { command: "corepack pnpm dev", url: "http://localhost:5199", reuseExistingServer: true },
});
