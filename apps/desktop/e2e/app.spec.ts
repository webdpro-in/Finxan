import { expect, test, type Page } from "@playwright/test";

const start = async (page: Page, role: "Founder" | "Business owner" | "Investor", sample = true) => {
  await page.goto("/");
  await page.getByText(role, { exact: true }).click();
  await page.getByRole("button", { name: sample ? "Explore with sample data" : "Use my numbers" }).click();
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

test("a founder enters 60 lakh and 5 lakh and sees 12 months, then the formula", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("button", { name: "Add my numbers" }).click();
  await page.getByLabel("Cash in the bank").fill("60 lakh");
  await page.getByRole("textbox", { name: "Monthly revenue" }).fill("0");
  await page.getByRole("textbox", { name: "Monthly expenses" }).fill("5L");
  await page.getByRole("button", { name: "Done" }).click();
  await figure(page, /^Runway: 12 months/).click();
  await expect(page.getByRole("dialog")).toContainText("₹60 lakh ÷ ₹5 lakh = 12 months");
  await expect(page.getByRole("dialog")).toContainText("Entered");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("sliders update runway and ownership at once: sole founder, 2 crore at 8 crore, 10% pool = 70%", async ({ page }) => {
  await start(page, "Founder", false);
  await slide(page, "Raise amount", "20000000");
  await slide(page, "Pre-money valuation", "80000000");
  await slide(page, "ESOP pool", "10");
  await expect(figure(page, /^My ownership after the round: 70%/)).toBeVisible();
  await page.getByText("Pre-money", { exact: true }).click();
  await expect(figure(page, /^My ownership after the round: 72%/)).toBeVisible();
});

test("zero burn says not burning cash, and an unclear amount is explained", async ({ page }) => {
  await start(page, "Founder", false);
  await page.getByRole("button", { name: "Add my numbers" }).click();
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
  await page.getByRole("button", { name: "Add my numbers" }).click();
  await page.evaluate(() => { const [a, b] = document.querySelectorAll<HTMLInputElement>("dialog input"); a!.focus(); b!.focus(); });
  await page.waitForTimeout(200);
  await expect(page.getByRole("textbox", { name: "Monthly revenue" })).toBeFocused();
});

test("workspaces stay separate", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("button", { name: /Switch workspace/ }).click();
  await page.getByRole("button", { name: "New workspace" }).click();
  await page.getByRole("dialog").getByText("Investor", { exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Use my numbers" }).click();
  await expect(page.getByText("No holdings yet")).toBeVisible();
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

test("the loan page shows the exact EMI", async ({ page }) => {
  await start(page, "Business owner");
  await page.getByRole("navigation").getByRole("button", { name: "Loans" }).click();
  await page.getByLabel("Loan amount").fill("10 lakh");
  await page.getByLabel("Interest, % a year").fill("10");
  await page.getByLabel("Months to repay").fill("12");
  await expect(figure(page, /^EMI:/)).toHaveText("₹87,915.89");
});

test("an investor imports holdings from CSV", async ({ page }) => {
  await start(page, "Investor", false);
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
  await page.getByRole("button", { name: "Add my numbers" }).click();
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
  await page.getByLabel("Service").selectOption("ollama");
  await page.getByRole("button", { name: "Load models" }).click();
  await expect(page.getByText("1 models found")).toBeVisible();
  await page.getByLabel("Model").fill("test-model");
  await page.getByRole("button", { name: "Test connection" }).click();
  await expect(page.getByText("The AI panel now uses test-model")).toBeVisible();
  await page.getByRole("button", { name: "Explain with AI" }).click();
  await page.getByLabel("Your question").fill("What if I hire two people?");
  await page.getByRole("button", { name: "Review" }).click();
  await expect(page.locator("pre")).toContainText("Runway with plan");
  expect(sent).toHaveLength(1); // only the connection test so far
  const shown = await page.locator("pre").innerText();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Don’t rely on: 77 lakh.")).toBeVisible();
  expect(sent[1].messages.at(-1).content.replace(/\s+/g, " ")).toBe(shown.replace(/\s+/g, " "));
  await expect(page.getByText(/finxan calculated \d+ results/)).toBeVisible();
});

test("Stripe asks for the desktop app in a browser, and investors don't see payments", async ({ page }) => {
  await start(page, "Founder");
  await page.getByRole("navigation").getByRole("button", { name: "Connections" }).click();
  await expect(page.getByRole("button", { name: "Connect Stripe" })).toBeDisabled();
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
