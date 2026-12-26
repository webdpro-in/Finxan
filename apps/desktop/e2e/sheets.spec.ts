import { expect, test, type Page } from "@playwright/test";

/** Stands in for the desktop side, so the real pages run against a sheet the test can change. */
const desktop = (page: Page, role: "founder" | "investor", rows: string[][]) => page.addInitScript(({ role, rows }) => {
  const m = (amount: string) => ({ amount, currency: "INR", source: "entered" });
  const plan = role === "founder" ? { growthPct: "0", extraHires: "0", hireCost: "0", raise: "0", preMoney: "80000000", closeMonth: "1", poolPct: "0", poolMode: "post", exitValue: "1000000000" } : { exitMultiple: "1", exitYears: "3", dilutionPct: "0", lossPct: "0" };
  const data = role === "founder" ? { asOf: "2026-01-01", cash: m("1"), revenue: m("0"), expenses: m("1"), hires: [], holders: [{ id: "h", name: "You", kind: "founder", me: true, pct: { value: "100", source: "assumed" } }] } : { asOf: "2026-01-01", holdings: [] };
  const w = window as unknown as Record<string, unknown>, settings: Record<string, string> = {};
  const state = { rows, modified: "1", linked: false, calls: [] as string[] }; w.sheet = state;
  const ws = [{ id: "w1", name: "Mine", role, currency: "INR", isSample: false, body: JSON.stringify({ data, plan, scenarios: [], options: [] }) }];
  w.__TAURI_INTERNALS__ = { invoke: async (cmd: string, a: Record<string, string>) => {
    state.calls.push(cmd);
    switch (cmd) {
      case "workspaces": return ws;
      case "setting": return settings[a.key!] ?? null;
      case "save_setting": settings[a.key!] = a.value!; return null;
      case "payments": case "sync_states": return [];
      case "sheet_pick": state.linked = true; return true;
      case "sheet_unlink": state.linked = false; return null;
      case "sheet_modified": if (state.modified === "gone") throw "budget.xlsx isn't where it was. If you moved or renamed it, choose it again."; return state.modified;
      case "sheet_read": return { kind: "file", name: "budget.xlsx", modified: state.modified, sheets: [{ name: "Budget", rows: state.rows }] };
      case "sheet_ready": case "has_stripe_key": case "has_ai_key": case "updates_configured": return false;
      default: return null;
    }
  } };
}, { role, rows });
const save = (page: Page, rows: string[][], modified: string) => page.evaluate(([r, m]) => Object.assign((window as unknown as { sheet: object }).sheet, { rows: r, modified: m }), [rows, modified] as const);
const connect = async (page: Page) => { await page.goto("/"); await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Connections" }).click(); await page.getByRole("button", { name: "Choose a file" }).click(); };
const ROWS = [["My budget"], ["Cash in bank", "6000000"], ["Total revenue", "300000"], ["Total expenses", "800000"]];

test("a founder links a sheet, sees 12 months, and follows a saved change", async ({ page }) => {
  await desktop(page, "founder", ROWS); await connect(page);
  const box = page.getByRole("dialog");
  await expect(box.getByRole("button", { name: /^Cash in the bank/ })).toContainText("₹60,00,000");
  await expect(box.getByRole("button", { name: "B2: 6000000, used for Cash in the bank" })).toBeVisible();
  await page.screenshot({ path: "test-results/sheet-cells.png" });
  await box.getByRole("button", { name: "Use these numbers" }).click();
  await expect(page.getByText("Connected", { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: "test-results/sheet-linked.png" });
  await page.getByRole("button", { name: "Go to dashboard" }).click();
  await expect(page.getByRole("button", { name: /^Runway: 12 months/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Runway: 12 months/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Connected");
  await page.keyboard.press("Escape");
  await save(page, [["A new row"], ...ROWS.slice(0, 1), ["Cash in bank", "3000000"], ...ROWS.slice(2)], "2");
  await expect(page.getByRole("button", { name: /^Runway: 6 months/ }).first()).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("Updated from budget.xlsx")).toBeVisible();
});

test("a sheet error changes nothing, says how to fix it, and disconnect keeps the numbers", async ({ page }) => {
  await desktop(page, "founder", ROWS); await connect(page);
  await page.getByRole("button", { name: "Use these numbers" }).click();
  await save(page, [ROWS[0]!, ["Cash in bank", "#Ref"], ...ROWS.slice(2)], "2");
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/Cell B2 has a spreadsheet error/).first()).toBeVisible();
  await expect(page.getByText("Needs attention")).toBeVisible();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("button", { name: "Choose a file" })).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Overview" }).click();
  await expect(page.getByRole("button", { name: /^Runway: 12 months/ }).first()).toBeVisible();
});

test("an investor links holdings, and an unavailable sign-in says so", async ({ page }) => {
  await desktop(page, "investor", [["Company", "Invested", "Date", "Ownership", "Valuation", "Valuation date"], ["Acme", "1000000", "2023-04-01", "0.015", "120000000", "2025-06-30"]]);
  await page.goto("/"); await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Connections" }).click();
  await expect(page.getByText("Coming soon")).toHaveCount(2);
  await page.getByRole("button", { name: "Choose a file" }).click();
  const box = page.getByRole("dialog");
  await box.getByText("0.015 or 1.5%").click();
  await expect(box.getByRole("cell", { name: "1.5%" })).toBeVisible();
  await box.getByRole("button", { name: "Use 1 holding" }).click();
  await expect(page.getByText("1 holding from “Budget”")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { sheet: { calls: string[] } }).sheet.calls.filter((c) => c.includes("write")))).toEqual([]);
});
