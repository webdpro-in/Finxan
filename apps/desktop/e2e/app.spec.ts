import { expect, test, type Page } from "@playwright/test";

type Role = "Founder" | "Business owner" | "Investor";
const NUMBERS: Record<Role, [string, string, string]> = { Founder: ["60 lakh", "0", "5L"], "Business owner": ["8 lakh", "6 lakh", "5 lakh"], Investor: ["5 lakh", "10 lakh", "2021-01-01"] };
const pick = async (page: Page, role: Role) => page.getByRole("button", { name: new RegExp(`^${role}`) }).click();
/** Answers the setup questions, up to and including the three numbers. */
const answer = async (page: Page, role: Role, numbers = NUMBERS[role]) => {
  await page.getByRole("button", { name: /^Use my numbers/ }).click();
  await page.getByRole("button", { name: /Indian Rupee/ }).click();
  for (const n of numbers) { await page.locator("#answer").fill(n); await page.getByRole("button", { name: "Next", exact: true }).click(); }
};
const start = async (page: Page, role: Role, sample = true, numbers?: [string, string, string]) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  await pick(page, role);
  if (sample) { await page.getByLabel("Show amounts in").selectOption("INR"); return page.getByRole("button", { name: /^Explore with sample data/ }).click(); }
  await answer(page, role, numbers);
  await expect(page.getByText("Your first result")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: /^Not now/ }).click();
};
const slide = (page: Page, name: string, value: string) => page.getByRole("slider", { name, exact: true }).fill(value);
const figure = (page: Page, name: RegExp) => page.getByRole("button", { name }).first();

test.beforeEach(({ page }) => { page.on("pageerror", (e) => { throw e; }); });

test("first launch asks the role, labels sample data, and remembers it", async ({ page }) => {
  await start(page, "Founder");
  await expect(page.getByText("Sample data.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Runway: .*Show formula/ }).first()).toBeVisible();
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByText("Sample data.")).toBeVisible();
});

test("a founder answers one question at a time, sees 12 months and the formula", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  await pick(page, "Founder");
  await answer(page, "Founder");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("12 months");
  await expect(page.getByText(/₹60 lakh ÷ ₹5 lakh = 12 months/)).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Razorpay" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /^Claude/ }).click();
  await expect(page.getByText("Import from Razorpay")).toBeVisible();
  await expect(page.getByText("Add finxan to Claude")).toBeVisible();
  await figure(page, /^Runway: 12 months/).click();
  await expect(page.getByRole("dialog")).toContainText("₹60 lakh ÷ ₹5 lakh = 12 months");
  await expect(page.getByRole("dialog")).toContainText("Entered");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("setup keeps its place after closing, goes back, and explains a bad amount", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  await pick(page, "Founder");
  await page.getByRole("button", { name: /^Use my numbers/ }).click();
  await page.getByRole("button", { name: /Indian Rupee/ }).click();
  await page.locator("#answer").fill("lots");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Try a number like 5 lakh or 5,00,000")).toBeVisible();
  await page.locator("#answer").fill("9 lakh");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.locator("#answer").fill("1 lakh");
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.locator("#answer")).toHaveValue("1 lakh");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator("#answer")).toHaveValue("9 lakh");
});

test("an owner gives three totals: profit works, and break-even waits for a real price", async ({ page }) => {
  await start(page, "Business owner", false);
  await expect(figure(page, /^Net profit a month: ₹2 lakh/)).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Sales to break even");
  await page.getByRole("navigation").getByRole("button", { name: "Pricing" }).click();
  await expect(page.getByText("Add your price and units first")).toBeVisible();
});

test("dollar samples show dollars", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  await pick(page, "Investor");
  await answer(page, "Investor");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2x");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /^\$ ?US Dollar/ }).click();
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /^Explore with sample data/ }).click();
  await expect(page.getByText("Sample data.")).toBeVisible();
  await expect(page.locator("main")).toContainText("$");
  await expect(page.locator("main")).not.toContainText("₹");
});

test("a what-if question changes the plan and puts it back", async ({ page }) => {
  await start(page, "Founder");
  const run = figure(page, /^Runway: .*Show formula/), before = await run.innerText();
  await page.getByRole("button", { name: "we don’t raise?" }).click();
  await expect(run).not.toHaveText(before);
  await page.getByRole("button", { name: "Back to my plan" }).click();
  await expect(run).toHaveText(before);
});

test("deleting can be undone, and search opens a page", async ({ page }) => {
  await start(page, "Investor");
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByLabel("Search pages, workspaces and money terms").fill("hold");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Holdings");
  const rows = page.locator("main tbody tr"), n = await rows.count();
  await page.getByRole("button", { name: /^(Remove|Delete)/ }).first().click();
  await expect(rows).toHaveCount(n - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(n);
});

test("the ChatGPT summary shows exactly what is copied, without names", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page, "Investor");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await page.getByRole("button", { name: "Copy for ChatGPT" }).click();
  const shown = await page.locator("pre").textContent();
  expect(shown).toContain("MOIC");
  expect(shown).not.toContain("Example Logistics");
  await page.getByRole("button", { name: "Copy only" }).click();
  await expect(page.getByText("Copied. Paste it into the chat.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(shown);
});

test("sliders update runway and ownership at once: sole founder, 2 crore at 8 crore, 10% pool = 70%", async ({ page }) => {
  await start(page, "Founder", false);
  await slide(page, "Raise amount", "20000000");
  await slide(page, "Pre-money valuation", "80000000");
  await slide(page, "ESOP pool", "10");
  await expect(figure(page, /^You keep: 70%/)).toBeVisible();
  await page.getByText("Pre-money", { exact: true }).click();
  await expect(figure(page, /^You keep: 72%/)).toBeVisible();
});

test("zero burn says not burning cash, and an unclear amount is explained", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await page.getByLabel("Cash in the bank").fill("lots");
  await page.getByRole("textbox", { name: "Monthly revenue" }).fill("5 lakh");
  await expect(page.getByText("Try a number like 5 lakh")).toBeVisible();
  await page.getByLabel("Cash in the bank").fill("10 lakh");
  await page.getByRole("textbox", { name: "Monthly expenses" }).fill("5 lakh");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(figure(page, /^Runway: Not burning cash/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Infinity|NaN/);
});

test("moving quickly between money fields keeps focus where it was put", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await page.evaluate(() => { const [a, b] = document.querySelectorAll<HTMLInputElement>("dialog input"); a!.focus(); b!.focus(); });
  await page.waitForTimeout(200);
  await expect(page.getByRole("textbox", { name: "Monthly revenue" })).toBeFocused();
});

test("workspaces stay separate", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("button", { name: /Switch workspace/ }).click();
  await page.getByRole("button", { name: "New workspace" }).click();
  await pick(page, "Investor");
  await answer(page, "Investor");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: /^Not now/ }).click();
  await expect(figure(page, /^MOIC: 2x/)).toBeVisible();
  await expect(page.getByText("Sample data.")).toHaveCount(0);
  await page.getByRole("button", { name: /Switch workspace/ }).click();
  await page.getByRole("button", { name: /Sample founder/ }).click();
  await expect(page.getByText("Sample data.")).toBeVisible();
});

test("every page of every role opens without errors", async ({ page }) => {
  test.slow();
  const roles = { Founder: ["Overview", "Scenarios", "Funding", "Hiring", "Ownership", "Reports", "Connections", "Settings"], "Business owner": ["Overview", "Compare plans", "Cash flow", "Profit", "Loans", "Pricing", "Reports", "Connections", "Settings"], Investor: ["Overview", "Holdings", "Scenarios", "Exits", "Reports", "Connections", "Settings"] } as const;
  for (const [role, pages] of Object.entries(roles)) {
    await page.goto("/"); await page.evaluate(() => localStorage.clear());
    await start(page, role as keyof typeof roles);
    for (const p of pages) {
      await page.getByRole("navigation").getByRole("button", { name: p, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p);
      await expect(page.locator("main")).not.toContainText(/NaN|Infinity|undefined/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${role} ${p} overflows`).toBe(true);
    }
  }
});

test("an owner checks a purchase and compares it", async ({ page }) => {
  await start(page, "Business owner");
  await expect(page.locator("main")).not.toContainText(/\bburn|runway|dilution/i);
  await page.getByRole("button", { name: "Can I afford this?" }).click();
  await page.getByLabel("What does it cost, once?").fill("50 lakh");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("dialog")).toContainText("you would run short");
  await page.getByRole("button", { name: "Save to compare" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Compare plans" }).click();
  await expect(page.getByRole("textbox", { name: "Name for Plan 4" })).toBeVisible();
});

test("the loan page shows the exact monthly payment", async ({ page }) => {
  await start(page, "Business owner");
  await page.getByRole("navigation").getByRole("button", { name: "Loans" }).click();
  await page.getByLabel("Loan amount").fill("10 lakh");
  await page.getByLabel("Interest, % a year").fill("10");
  await page.getByLabel("Months to repay").fill("12");
  await expect(figure(page, /^Monthly loan payment:/)).toHaveText("₹87,915.89");
});

test("an investor imports holdings from CSV", async ({ page }) => {
  await start(page, "Investor", false);
  await page.getByRole("navigation").getByRole("button", { name: "Holdings" }).click();
  await page.getByRole("button", { name: /^(Remove|Delete)/ }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Overview" }).click();
  await expect(page.getByText("No holdings yet")).toBeVisible();
  await page.getByRole("button", { name: "Import a CSV file" }).click();
  await page.getByLabel("Holdings CSV file").setInputFiles({ name: "h.csv", mimeType: "text/csv", buffer: Buffer.from("company,invested,date,ownership_pct,valuation,valuation_date,status,proceeds,proceeds_date\nAcme,1000000,2021-01-01,1,300000000,2024-01-01,estimated,,\nBroken,abc,2021-01-01,1,1,2024-01-01,,,\n") });
  await expect(page.getByText("Line 3: Invested amount is not a number")).toBeVisible();
  await page.getByRole("button", { name: "Add 1 to my holdings" }).click();
  await expect(figure(page, /^MOIC: 3x/)).toBeVisible();
  await expect(page.getByText("Estimated", { exact: true })).toBeVisible();
});

test("Razorpay CSV fills monthly revenue, without duplicates, and can be deleted", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  const file = { name: "p.csv", mimeType: "text/csv", buffer: Buffer.from("id,amount,currency,status,fee,created_at,email\npay_1,300000,INR,captured,6000,2025-10-03,a@example.com\npay_2,100000,INR,captured,2000,2025-10-09,b@example.com\n") };
  for (const count of ["2 new", "0 new"]) {
    await page.getByRole("button", { name: "Import CSV" }).click();
    await page.getByLabel("Razorpay CSV file").setInputFiles(file);
    await page.getByRole("button", { name: "Import 2 records" }).click();
    await expect(page.getByText(`${count} Razorpay records imported.`)).toBeVisible();
  }
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("example.com");
  await page.getByRole("button", { name: "Use as monthly revenue" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Edit numbers" }).click();
  await expect(page.getByRole("textbox", { name: "Monthly revenue" })).toHaveValue("₹4,00,000");
  await expect(page.getByRole("dialog")).toContainText("Imported");
  await page.keyboard.press("Escape");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await page.getByRole("button", { name: "Delete data" }).click();
  await expect(page.getByText("Nothing imported")).toBeVisible();
});

test("AI: nothing is sent before consent, tools run here, and invented numbers are flagged", async ({ page }) => {
  const sent: any[] = [];
  await page.route("http://localhost:11434/**", async (r) => {
    if (r.request().url().endsWith("/models")) return r.fulfill({ json: { data: [{ id: "test-model" }] } });
    const body = r.request().postDataJSON(); sent.push(body);
    const last = body.messages.at(-1);
    const message = last.role === "tool" ? { content: "Two more hires shorten your runway. You could also save ₹77 lakh." } : body.tools?.length ? { content: null, tool_calls: [{ id: "c1", function: { name: "what_if", arguments: '{"extraHires":"2"}' } }] } : { content: "ready" };
    return r.fulfill({ json: { choices: [{ message }] } });
  });
  await start(page, "Founder");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await page.getByRole("button", { name: "Set up", exact: true }).click();
  await page.getByLabel("Service").selectOption("ollama");
  await page.getByRole("button", { name: "Load models" }).click();
  await expect(page.getByText("1 models found")).toBeVisible();
  await page.getByLabel("Model").fill("test-model");
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText("The AI panel now uses test-model")).toBeVisible();
  await page.getByRole("button", { name: "Ask AI" }).filter({ visible: true }).click();
  await page.getByLabel("Your question").fill("What if I hire two people?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator("pre")).toContainText("Runway with plan");
  expect(sent).toHaveLength(1); // only the connection test so far
  const shown = await page.locator("pre").innerText();
  await page.getByRole("button", { name: "Agree and send" }).click();
  await expect(page.getByText("Don’t rely on: 77 lakh.")).toBeVisible();
  expect(sent[1].messages.at(-1).content.replace(/\s+/g, " ")).toBe(shown.replace(/\s+/g, " "));
  await expect(page.getByText("See how it was calculated")).toBeVisible();
  // Agreeing once doesn't agree to the next question.
  await page.getByLabel("Your question").fill("And three people?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "Agree and send" })).toBeVisible();
  expect(sent).toHaveLength(3);
});

test("Stripe asks for the desktop app in a browser, and investors don't see payments", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await expect(page.getByRole("button", { name: "Connect Stripe" })).toBeDisabled();
  await page.evaluate(() => localStorage.clear());
  await start(page, "Investor");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await expect(page.getByRole("button", { name: "Copy for ChatGPT" })).toBeVisible();
  await expect(page.getByText("Stripe", { exact: true })).toHaveCount(0);
});

test("saves a real PDF report", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("navigation").getByRole("button", { name: "Reports" }).click();
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as PDF" }).click()]);
  const path = await d.path();
  const bytes = (await import("node:fs")).readFileSync(path);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  if (process.env.SHOTS) (await import("node:fs")).writeFileSync(`${process.env.SHOTS}/report.pdf`, bytes);
});

test("keyboard: arrow keys read the chart, shortcuts change page, theme sticks", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("img", { name: /Cash forecast/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^End of /)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+3");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Funding");
  await page.getByRole("navigation").getByRole("button", { name: "Settings" }).click();
  await page.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("an investor sees all companies together, or one at a time", async ({ page }) => {
  await start(page, "Investor");
  const show = page.getByRole("combobox", { name: "Show" }), value = figure(page, /^Worth today/);
  await expect(show).toHaveValue("");
  const total = await value.textContent();
  await show.selectOption({ label: "Example Health" });
  await expect(value).toHaveText("₹24 lakh");
  await expect(page.getByRole("heading", { name: "Example Health" })).toBeVisible();
  await page.getByRole("button", { name: "Next company" }).click();
  await expect(value).toHaveText("₹12.6 lakh");
  await show.selectOption("");
  await expect(value).toHaveText(total!);
});

test("starts light, and nothing spills sideways from phone to desktop width", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await start(page, "Founder");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  for (const width of [390, 800, 1100, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    for (const name of ["Overview", "Scenarios", "Funding", "Hiring", "Ownership", "Reports", "Connections", "Settings"]) {
      if (width < 768) await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name, exact: true }).click();
      expect(await page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("on a phone, three buttons sit at the bottom and the menu slides in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, "Founder");
  const bar = page.getByRole("navigation", { name: "Quick" }), menu = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByRole("button")).toHaveCount(3);
  await expect(menu).toBeHidden();
  await bar.getByRole("button", { name: "Connections" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connections");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(menu.getByRole("button", { name: "Ownership" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await bar.getByRole("button", { name: "Ask AI" }).click();
  await expect(page.getByRole("complementary", { name: "Ask AI" })).toBeVisible();
  await bar.getByRole("button", { name: "Overview" }).click();
  await expect(page.getByRole("complementary", { name: "Ask AI" })).toHaveCount(0);
});

test("what-if cards show their result first, try it, and put the plan back", async ({ page }) => {
  await start(page, "Founder");
  const runway = figure(page, /^Runway: .*Show formula/), before = await runway.textContent(), card = page.getByRole("button", { name: /^We don’t raise\?/ });
  await expect(card).toContainText(`Your plan: ${before}`);
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(card).toContainText((await runway.textContent())!);
  expect(await runway.textContent()).not.toBe(before);
  await page.getByRole("button", { name: "Back to my plan" }).click();
  await expect(runway).toHaveText(before!);
});

test("without an AI, finxan answers from its own numbers in the chosen language, and sends nothing", async ({ page }) => {
  const out: string[] = []; page.on("request", (r) => { if (!r.url().startsWith("http://localhost")) out.push(r.url()); });
  await start(page, "Founder");
  await page.getByRole("button", { name: "Ask AI" }).filter({ visible: true }).click();
  const panel = page.getByRole("complementary", { name: "Ask AI" });
  await panel.getByRole("button", { name: "How much of my company will I own?" }).click();
  await expect(panel.getByText("After this round you would own 40.53%")).toBeVisible();
  await panel.getByLabel("Language").selectOption("e");
  await panel.getByRole("button", { name: "¿Qué parte de la empresa tendré?" }).click();
  await expect(panel.getByText("tendrías el 40,53%")).toBeVisible();
  await panel.getByLabel("Your question").fill("¿Qué tiempo hace hoy?");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.getByText("con una IA conectada")).toBeVisible();
  expect(out).toEqual([]);
});

test("starts in dollars, and any currency can be chosen for the setup and the samples", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Get started" }).click();
  await pick(page, "Founder");
  await expect(page.getByLabel("Show amounts in")).toHaveValue("USD");
  await page.getByRole("button", { name: /^Use my numbers/ }).click();
  await page.getByLabel("Or any other currency").selectOption("CHF");
  await page.getByRole("button", { name: "Use CHF" }).click();
  await page.locator("#answer").fill("300K");
  await expect(page.locator("#answer-note")).toHaveText(/CHF\s300,000/);
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByLabel("Show amounts in").selectOption("USD");
  await page.getByRole("button", { name: /^Explore with sample data/ }).click();
  await expect(page.locator("main")).toContainText("$");
  await expect(page.locator("main")).not.toContainText("₹");
  // Sample numbers are invented, so they can switch without a rate.
  await page.getByRole("button", { name: "Currency: USD. Change currency" }).click();
  await page.getByRole("dialog").getByLabel("Currency").selectOption("JPY");
  await page.getByRole("button", { name: "Use JPY" }).click();
  await expect(page.locator("main")).toContainText("¥");
});

test("changing currency converts real numbers only at the rate you give, keeps it on record, and can be undone", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("button", { name: "Currency: INR. Change currency" }).click();
  const box = page.getByRole("dialog");
  await box.getByLabel("Currency").selectOption("EUR");
  await expect(box.getByRole("button", { name: "Use EUR" })).toBeDisabled();
  await box.getByLabel("1 INR in EUR").fill("0.01");
  await expect(box).toContainText("₹5 lakh becomes €5,000");
  await box.getByRole("button", { name: "Use EUR" }).click();
  await expect(figure(page, /^Net burn/)).toContainText("€5K");
  await expect(figure(page, /^Runway/)).toContainText("12");
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(figure(page, /^Net burn/)).toContainText("₹5 lakh");
  await page.getByRole("button", { name: "Currency: INR. Change currency" }).click();
  await box.getByLabel("Currency").selectOption("EUR");
  await box.getByLabel("1 INR in EUR").fill("0.01");
  await box.getByRole("button", { name: "Use EUR" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("Converted at 1 INR = 0.01 EUR")).toBeVisible();
});

test("the AI can change numbers and lists, but only after you approve, and you can undo it", async ({ page }) => {
  await page.route("http://localhost:11434/**", async (r) => {
    const body = r.request().url().endsWith("/models") ? null : r.request().postDataJSON();
    if (!body) return r.fulfill({ json: { data: [{ id: "m" }] } });
    const last = body.messages.at(-1), call = (id: string, name: string, args: object) => ({ id, function: { name, arguments: JSON.stringify(args) } });
    const message = last.role === "tool" ? { content: "The changes are ready for you to check." } : body.tools?.length ? { content: null, tool_calls: [call("1", "change_numbers", { expenses: "-10%", cash: "7777777" }), call("2", "change_list", { action: "add", list: "hires", name: "Designer", monthlyCost: "60000", startMonth: "2" }), call("3", "save_scenario", { name: "Lean year", raise: "0" })] } : { content: "ready" };
    return r.fulfill({ json: { choices: [{ message }] } });
  });
  await start(page, "Founder");
  const nav = page.getByRole("navigation");
  await nav.getByRole("button", { name: "Connections" }).click();
  // The connected AI comes first in the list.
  const titles = await page.getByRole("heading").allInnerTexts();
  expect(titles).toContain("Claude desktop app");
  expect(titles.indexOf("Answers inside finxan")).toBeGreaterThan(-1);
  expect(titles.indexOf("Answers inside finxan")).toBeLessThan(titles.indexOf("Claude desktop app"));
  await page.getByRole("button", { name: "Set up", exact: true }).click();
  await page.getByLabel("Service").selectOption("ollama");
  await page.getByLabel("Model").fill("m");
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText("The AI panel now uses m")).toBeVisible();
  await nav.getByRole("button", { name: "Overview" }).click();
  const runway = figure(page, /^Runway: /), before = await runway.innerText();
  await page.getByRole("button", { name: "Ask AI" }).filter({ visible: true }).click();
  await page.getByLabel("Your question").fill("Cut expenses 10% and add a designer at 60000 from month 2");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByRole("button", { name: "Agree and send" }).click();
  const card = page.getByRole("region", { name: "Suggested changes" });
  await expect(card).toContainText("₹9,00,000");
  await expect(card).toContainText("₹8,10,000");
  await expect(card).toContainText("New hire: Designer");
  await expect(card).toContainText("New scenario: Lean year");
  await expect(card).toContainText("Check 7777777.");
  expect(await runway.innerText()).toBe(before);
  await card.getByRole("button", { name: "Apply changes" }).click();
  await expect(card).toContainText("Changes applied");
  await expect(runway).not.toHaveText(before);
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(runway).toHaveText(before);
  await card.getByRole("button", { name: "Apply changes" }).click();
  await nav.getByRole("button", { name: "Hiring" }).click();
  await expect(page.locator("main").locator('input[value="Designer"]')).toHaveCount(1);
  await page.waitForTimeout(400);
  await page.reload();
  await nav.getByRole("button", { name: "Hiring" }).click();
  await expect(page.locator("main").locator('input[value="Designer"]')).toHaveCount(1);
});

test("an investor sees what is real before what might happen, and what a target would take", async ({ page }) => {
  await start(page, "Investor");
  await expect(page.locator("main")).toContainText("of that is cash you’ve received");
  await expect(figure(page, /^Cash back/)).toHaveText("0.38x");
  const checks = page.getByRole("region", { name: "Worth knowing first" });
  await expect(checks).toContainText("valuations are over a year old");
  await expect(checks).toContainText("Much of it rests on");
  await checks.getByRole("button", { name: "Look closer" }).first().click();
  await expect(page.getByRole("heading", { name: "Holdings", level: 2 })).toBeVisible();
  await page.getByRole("navigation").getByRole("button", { name: "Overview" }).click();
  const target = page.locator("section", { has: page.getByRole("heading", { name: "What has to happen to reach my target?" }) }).last(), need = target.getByRole("button"), at3 = await need.innerText();
  await target.getByLabel("Money back on everything invested").fill("5");
  await expect(need).not.toHaveText(at3);
});

test("a founder sets a goal, gets the option that fits, and can put it in the plan", async ({ page }) => {
  await start(page, "Founder");
  await expect(page.getByRole("region", { name: "Worth knowing first" })).toContainText("When to start raising");
  await page.getByRole("navigation").getByRole("button", { name: "Funding" }).click();
  const fit = page.locator("section", { has: page.getByRole("heading", { name: "Which one fits you?" }) }).last();
  await expect(fit).toContainText("Larger round fits your goal best");
  await fit.getByText("Keeping more of it", { exact: true }).click();
  await expect(fit).toContainText("Smaller round fits your goal best");
  await fit.getByLabel("Cash must last at least").fill("48");
  await fit.getByLabel("I want to keep at least").fill("50");
  await expect(fit).toContainText("Nothing here meets both limits");
  await fit.getByLabel("I want to keep at least").fill("0");
  await expect(fit).toContainText("Larger round fits your goal best");
  await fit.getByRole("button", { name: "Use in my plan" }).click();
  await expect(page.getByText("Larger round is now in your plan.")).toBeVisible();
});

test("every analysis page says what its numbers mean, and each number opens its formula", async ({ page }) => {
  test.slow();
  const roles = { Founder: ["Scenarios", "Hiring", "Ownership", "Reports"], "Business owner": ["Cash flow", "Profit", "Loans", "Pricing", "Reports"], Investor: ["Holdings", "Scenarios", "Exits", "Reports"] } as const;
  for (const [role, pages] of Object.entries(roles)) {
    await page.goto("/"); await page.evaluate(() => localStorage.clear());
    await start(page, role as keyof typeof roles);
    for (const p of pages) {
      await page.getByRole("navigation").getByRole("button", { name: p, exact: true }).click();
      const box = page.getByRole("region", { name: p === "Reports" ? "In short" : "What this means" });
      await expect(box.getByRole("listitem").first(), `${role} ${p}`).toBeVisible();
      await box.getByRole("button", { name: /Show formula/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
    }
  }
});

test("the pricing answer follows the slider", async ({ page }) => {
  await start(page, "Business owner");
  await page.getByRole("navigation").getByRole("button", { name: "Pricing" }).click();
  await expect(page.locator("main")).toContainText("Raise prices 5% and you can lose up to 205 sales a month");
  await page.getByLabel("Price change").fill("-10");
  await expect(page.locator("main")).toContainText("Cut prices 10% and you need");
});
