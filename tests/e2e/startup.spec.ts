import { expect, test } from "playwright/test";

import {
  expectIcons,
  expectNoHorizontalScroll,
  menuButton,
  pathRows,
  rankInput,
  strategySelect,
} from "./helpers";

test("controls stay disabled until the application finishes loading", async ({
  page,
}) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/*.js", async (route) => {
    await promise;
    await route.continue();
  });
  await page.goto("./", { waitUntil: "commit" });
  const input = rankInput(page);
  const select = strategySelect(page);
  const toggle = page.locator("#theme-toggle");
  try {
    await expect(input).toBeDisabled();
    await expect(select).toBeDisabled();
    await expect(toggle).toBeVisible();
    await expect(toggle).toBeDisabled();
    await expect(menuButton(page)).toBeHidden();
    await expect(page.getByRole("alert")).toHaveCount(0);
  } finally {
    resolve();
  }
  await expect(toggle).toBeEnabled();
  await expect(menuButton(page)).toBeVisible();
  await select.selectOption("target-second");
  await input.fill("０1２3");
  await expect(pathRows(page).last()).toHaveText("2位");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a failed module load explains how to recover and reload restores calculation", async ({
  page,
}) => {
  await page.route("**/*.js", (route) => route.abort());
  await page.goto("./");
  await expect(page.getByRole("alert")).toContainText("再読み込み");
  await expect(page.locator("#theme-toggle")).toBeDisabled();
  await expect(rankInput(page)).toBeDisabled();
  await expect(strategySelect(page)).toBeDisabled();
  await page.unroute("**/*.js");
  await page.reload();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("#theme-toggle")).toBeEnabled();
  await rankInput(page).fill("2");
  await expect(pathRows(page)).toHaveCount(2);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
  test("the notice explains how to enable calculation", async ({ page }) => {
    await page.goto("./");
    const notice = page.locator("noscript");
    await expect(
      notice.getByText(/JavaScriptが無効.*再読み込み/),
    ).toBeVisible();
    await expectIcons(notice);
    await expectNoHorizontalScroll(page.locator("html"));
  });
});
