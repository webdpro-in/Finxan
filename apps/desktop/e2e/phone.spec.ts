import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

/** The version that goes on a phone's home screen, tested from its real build, in a folder as on the website. */
const OUT = "test-results-phone", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
test.describe.configure({ mode: "serial" });
let server: Server, url = "";
test.beforeAll(async () => {
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "phone", "--outDir", OUT, "--logLevel", "error"]);
  server = createServer((q, r) => { const p = new URL(q.url!, "http://x").pathname.replace(/^\/Finxan\/phone\//, ""), f = join(OUT, p || "index.html"); if (!existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream" }); r.end(readFileSync(f)); });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  url = `http://localhost:${(server.address() as { port: number }).port}/Finxan/phone/`;
});
test.afterAll(() => { server?.closeAllConnections(); server?.close(); });
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("an iPhone gets steps to add finxan to the home screen", async ({ browser }) => {
  const p = await (await browser.newContext({ userAgent: IPHONE, viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(url);
  await expect(p.getByRole("heading", { name: "Add finxan to your home screen" })).toBeVisible();
  await expect(p.getByText("Choose Add to Home Screen, then Add.")).toBeVisible();
});

test("the phone version keeps numbers and opens with no internet", async ({ page, context }) => {
  const bad: string[] = []; page.on("console", (m) => { if (m.type() === "error") bad.push(m.text()); }); page.on("pageerror", (e) => bad.push(e.message));
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.getByRole("button", { name: /Use it in the browser/ }).click();
  await expect(page.getByText("your numbers stay on this phone")).toBeVisible();
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByRole("button", { name: /^Founder/ }).click();
  await page.getByRole("button", { name: /^Explore with sample data/ }).click();
  await expect(page.getByText("Sample data.")).toBeVisible();
  await new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Sample data.")).toBeVisible();
  // Reports load on demand, so this also proves the saved copy is complete.
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Reports" }).click();
  await expect(page.getByRole("button", { name: "Save as PDF" })).toBeVisible();
  await page.getByRole("button", { name: "Ask AI" }).last().click();
  await expect(page.getByRole("button", { name: "Talk to finxan" })).toHaveCount(0);
  await page.getByLabel("Your question").fill("How long will my cash last?"); await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Answered on this phone")).toBeVisible();
  await page.getByRole("button", { name: "Connections" }).last().click();
  await expect(page.getByText(/need the Mac, Windows or Linux app/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Stripe" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(bad).toEqual([]);
});
