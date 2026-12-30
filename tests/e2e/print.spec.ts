import { expect, type Page, test } from "playwright/test";

import {
  aboutButton,
  gotoWithPausedClock,
  menuButton,
  openAbout,
  pathRows,
  rankInput,
  setComposingValue,
  strategySelect,
} from "./helpers";
import { expectPathPdf } from "./print";

test.describe("pending input", () => {
  test.beforeEach(async ({ page }) => {
    await gotoWithPausedClock(page);
    await strategySelect(page).selectOption("match-heavy");
    await rankInput(page).fill("15001");
    await page.clock.runFor(200);
    await expect(pathRows(page)).toHaveCount(139);
  });

  async function expectPrintedRank(page: Page, rank: number | null) {
    const printed = page.locator(".print-rank");
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await page.emulateMedia({ media: "print" });
    await expect(printed).toBeVisible();
    await expect(printed).toHaveText(rank === null ? "—" : String(rank));
    await expect(page.getByRole("alert")).toHaveCount(0);
    const rows = pathRows(page);
    if (rank === null) await expect(rows).toHaveCount(0);
    else await expect(rows.first()).toContainText(`${rank}位`);
    await page.emulateMedia({ media: null });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(printed).toBeHidden();
  }

  test("printing flushes pending valid and invalid input without rewriting it", async ({
    page,
    browserName,
  }) => {
    const input = rankInput(page);
    await input.fill("０1２");
    await expect(pathRows(page).first()).toContainText("15001位");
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
    await expect(page.getByRole("alert")).toBeVisible();
  });

  test("printing during composition keeps the last parsed rank and path", async ({
    page,
  }) => {
    const input = rankInput(page);
    await input.fill("456");
    await input.dispatchEvent("compositionstart");
    await setComposingValue(input, "１２");
    await expectPrintedRank(page, 15001);
    await expect(input).toHaveValue("１２");
    await expect(input).toBeFocused();
    await input.dispatchEvent("compositionend");
    await page.clock.runFor(199);
    await expect(pathRows(page).first()).toContainText("15001位");
    await page.clock.runFor(1);
    await expectPrintedRank(page, 12);
  });

  test("flushing pending input keeps About open and its link focused", async ({
    page,
  }) => {
    await rankInput(page).fill("12");
    const dialog = await openAbout(page);
    const link = dialog.getByRole("link").first();
    await link.focus();
    await expectPrintedRank(page, 12);
    await expect(link).toBeFocused();
    await expect(rankInput(page)).toHaveValue("12");
  });
});

for (const about of [false, true]) {
  test(`printing the full path with ${about ? "About" : "the menu"} open preserves the overlay`, async ({
    page,
    browserName,
  }) => {
    await page.emulateMedia({
      colorScheme: about ? "dark" : "light",
      reducedMotion: "no-preference",
    });
    await page.goto("./");
    await strategySelect(page).selectOption("match-heavy");
    await rankInput(page).fill("15001");
    const rows = pathRows(page);
    await expect(rows).toHaveCount(139);
    await menuButton(page).click();
    const aboutItem = aboutButton(page);
    await expect(aboutItem).toBeVisible();
    const dialog = page.getByRole("dialog");
    const link = dialog.getByRole("link").last();
    if (about) {
      // A click retry can scroll the animated popover offscreen and dismiss it.
      await aboutItem.press("Enter");
      await expect(dialog).toBeVisible();
      await link.focus();
      await expect(link).toBeFocused();
    }
    const copy = page.locator(".print-about");
    await expect(copy).toBeHidden();
    await page.emulateMedia({ media: "print" });
    await expect(rows).toHaveCount(139);
    await expect(rows.last()).toHaveText("1位", { useInnerText: true });
    const result = page.getByRole("article");
    await expect
      .poll(() =>
        result.evaluate((el) => el.getAnimations({ subtree: true }).length),
      )
      .toBe(0);
    expect(
      await rows.evaluateAll((items) =>
        items.every((item) => item.checkVisibility({ opacityProperty: true })),
      ),
    ).toBe(true);
    await expect(copy).toBeVisible({ visible: about });
    if (about) {
      await expect(copy.getByRole("heading")).toHaveText("このサイトについて");
      await expect(copy.getByRole("link")).toHaveText(
        await dialog.getByRole("link").allTextContents(),
      );
      expect(
        await copy.evaluate(
          (el, last) =>
            !!last &&
            el.getBoundingClientRect().top >=
              last.getBoundingClientRect().bottom,
          await rows.last().elementHandle(),
        ),
      ).toBe(true);
    }
    if (browserName === "chromium") {
      await expectPathPdf(page, await page.pdf({ format: "A4" }), 15001, about);
    }
    await page.emulateMedia({ media: "screen" });
    await expect(copy).toBeHidden();
    if (about) await expect(link).toBeFocused();
    else await expect(aboutItem).toBeVisible();
  });
}
