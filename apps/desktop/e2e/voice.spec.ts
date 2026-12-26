import { expect, test, type Page } from "@playwright/test";

/** Stands in for the desktop side: a microphone that hears `heard`, and a voice that records what it was asked to say. */
const desktop = (page: Page, heard: string, settings: Record<string, string> = {}) => page.addInitScript(({ heard, settings }) => {
  const m = (amount: string) => ({ amount, currency: "INR", source: "entered" });
  const data = { asOf: "2026-01-01", cash: m("6000000"), revenue: m("0"), expenses: m("500000"), hires: [], holders: [{ id: "h", name: "You", kind: "founder", me: true, pct: { value: "100", source: "entered" } }] };
  const plan = { growthPct: "0", extraHires: "0", hireCost: "0", raise: "20000000", preMoney: "80000000", closeMonth: "4", poolPct: "0", poolMode: "post", exitValue: "1000000000" };
  const w = window as unknown as Record<string, any>, handlers: Record<string, number> = {}, callbacks: Record<number, (e: unknown) => void> = {}; let id = 0;
  w.v = { calls: [] as string[], said: [] as Record<string, unknown>[], settings, fire: (event: string, payload: unknown) => callbacks[handlers[event]!]?.({ event, id: 1, payload }) };
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  w.__TAURI_INTERNALS__ = {
    transformCallback: (f: (e: unknown) => void) => { callbacks[++id] = f; return id; },
    invoke: async (cmd: string, a: Record<string, any>) => {
      w.v.calls.push(cmd);
      switch (cmd) {
        case "plugin:event|listen": handlers[a.event] = a.handler; return a.handler;
        case "workspaces": return [{ id: "w1", name: "Mine", role: "founder", currency: "INR", isSample: false, body: JSON.stringify({ data, plan, scenarios: [], options: [] }) }];
        case "setting": return settings[a.key] ?? null;
        case "save_setting": settings[a.key] = a.value; return null;
        case "payments": case "sync_states": return [];
        case "voice_ready": return true;
        case "voice_heard": return heard;
        case "voice_say": w.v.said.push(a); return null;
        case "sheet_ready": case "has_stripe_key": case "has_ai_key": case "updates_configured": return false;
        default: return null;
      }
    },
  };
}, { heard, settings });
const v = <T,>(page: Page, f: string) => page.evaluate(`window.v.${f}`) as Promise<T>;

test("holding fn opens the assistant, listens, and answers aloud from the engine", async ({ page }) => {
  await desktop(page, "How long will my cash last?");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate("window.v.fire('talk-key', true)");
  await expect(page.getByRole("complementary", { name: "Ask AI" }).getByRole("status")).toContainText("Listening");
  await page.waitForTimeout(500);
  await page.evaluate("window.v.fire('talk-key', false)");
  await expect(page.getByText("At today’s pace your cash lasts 12 months. With this plan it lasts 52 months.")).toBeVisible();
  await expect.poll(() => v<any[]>(page, "said")).toHaveLength(1);
  expect((await v<any[]>(page, "said"))[0]).toMatchObject({ lang: "a", voice: "af_heart", text: "At today’s pace your cash lasts 12 months. With this plan it lasts 52 months." });
});

test("tapping the microphone stops by itself after silence, and hearing nothing says so", async ({ page }) => {
  await desktop(page, "");
  await page.goto("/");
  await page.getByRole("button", { name: "Ask AI" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Talk to finxan" }).click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await page.evaluate("[0.2,0.2,0.2,0.2].forEach((x) => window.v.fire('voice-level', x))");
  await page.waitForTimeout(1900);
  await page.evaluate("window.v.fire('voice-level', 0)");
  await expect(page.getByText("I didn’t hear anything.")).toBeVisible();
  expect(await v<any[]>(page, "said")).toEqual([]);
});

test("the language and voice chosen in Settings are the ones used, and are saved", async ({ page }) => {
  await desktop(page, "");
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: /^हिन्दी/ }).click();
  await page.getByLabel("Voice", { exact: true }).selectOption("hm_omega");
  await page.getByRole("button", { name: "Hear this voice" }).click();
  await expect.poll(() => v<any[]>(page, "said")).toHaveLength(1);
  const said = (await v<any[]>(page, "said"))[0];
  expect(said).toMatchObject({ lang: "h", voice: "hm_omega" });
  expect(said.text).toContain("12 महीने");
  expect(JSON.parse(await v<string>(page, "settings.voice"))).toMatchObject({ lang: "h", voice: "hm_omega" });
  await page.getByText("Hold fn to talk").or(page.getByText("Hold F2 to talk")).click();
  await page.evaluate("window.v.fire('talk-key', true)");
  await expect(page.getByRole("complementary", { name: "Ask AI" })).toHaveCount(0);
});

test("a spoken what-if is worked out without an AI, and Keep talking listens again until you go quiet", async ({ page }) => {
  await desktop(page, "What if I don’t raise?");
  await page.goto("/");
  await page.getByRole("button", { name: "Ask AI" }).filter({ visible: true }).click();
  const listens = async () => (await v<string[]>(page, "calls")).filter((c) => c === "voice_listen").length;
  await page.getByRole("button", { name: "Talk to finxan" }).click();
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(page.getByText("If you didn’t raise, your cash would last 12 months, compared with 52 months in your plan.")).toBeVisible();
  await page.waitForTimeout(300);
  expect(await listens()).toBe(1);
  await page.getByLabel(/^Keep talking/).check();
  await page.getByRole("button", { name: "Talk to finxan" }).click();
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect.poll(listens).toBe(3);
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await page.getByLabel(/^Keep talking/).uncheck();
});
