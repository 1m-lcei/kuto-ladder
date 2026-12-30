import { expect, type Page, test } from "playwright/test";

import { expectPathPdf } from "./print";

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  await page.clock.pauseAt(Date.now() + 1000);
  await page.locator("select").selectOption("match-heavy");
  await page.locator("#rank").fill("15001");
  await page.clock.runFor(200);
  await expect(page.locator(".rank-step")).toHaveCount(139);
});

async function expectPrintedRank(page: Page, rank: number | null) {
  const printed = page.locator(".print-rank");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  await expect(printed).toBeVisible();
  await expect(printed).toHaveText(rank === null ? "—" : String(rank));
  const rows = page.locator(".rank-number");
  if (rank === null) await expect(rows).toHaveCount(0);
  else await expect(rows.first()).toHaveText(`${rank}位`);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(printed).toBeHidden();
}

test("printing flushes pending valid and invalid input without rewriting it", async ({
  page,
  browserName,
}) => {
  const input = page.locator("#rank");
  await input.fill("０1２");
  await expect(page.locator(".rank-number").first()).toHaveText("15001位");
  if (browserName === "chromium") {
    await expectPathPdf(page, await page.pdf({ format: "A4" }), 12);
  }
  await expectPrintedRank(page, 12);
  await expect(input).toHaveValue("０1２");
  await expect(input).toBeFocused();
  await input.fill("15002");
  await expectPrintedRank(page, null);
  await expect(input).toHaveValue("15002");
  await expect(input).toBeFocused();
});

test("printing during composition keeps the last parsed rank and path", async ({
  page,
}) => {
  const input = page.locator("#rank");
  await input.fill("456");
  await input.evaluate((el: HTMLInputElement) => {
    el.dispatchEvent(new CompositionEvent("compositionstart"));
    el.value = "１２";
    el.dispatchEvent(new InputEvent("input", { isComposing: true }));
  });
  await expectPrintedRank(page, 15001);
  await expect(input).toHaveValue("１２");
  await expect(input).toBeFocused();
  await input.dispatchEvent("compositionend");
  await page.clock.runFor(199);
  await expect(page.locator(".rank-number").first()).toHaveText("15001位");
  await page.clock.runFor(1);
  await expectPrintedRank(page, 12);
});

test("flushing pending input keeps About open and its link focused", async ({
  page,
}) => {
  await page.locator("#rank").fill("12");
  await page.locator("#menu-trigger").click();
  await page.locator("#about-trigger").click();
  const link = page.locator("#about-dialog:modal .about-links a").first();
  await link.focus();
  await expectPrintedRank(page, 12);
  await expect(link).toBeFocused();
  await expect(page.locator("#rank")).toHaveValue("12");
});
