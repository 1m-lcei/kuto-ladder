import { expect, test } from "playwright/test";

import {
  aboutButton,
  expectNoHorizontalScroll,
  menuButton,
  openAbout,
  pathRows,
  quickMode,
  rankInput,
  strategySelect,
} from "./helpers";

test("Tab leaves the menu in either direction and Escape returns to the trigger", async ({
  page,
}) => {
  await page.goto("./");
  const trigger = menuButton(page);
  const about = aboutButton(page);
  await trigger.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { checked: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(about).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(rankInput(page)).toBeFocused();
  await expect(about).toBeHidden();

  await trigger.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(trigger).toBeFocused();
  await expect(about).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: /モードに切り替える/ }),
  ).toBeFocused();
  await expect(about).toBeHidden();

  await trigger.press("Enter");
  await expect(about).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(about).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("scrolling past the menu closes it and restores quick keyboard input", async ({
  page,
}) => {
  await page.goto("./");
  await quickMode(page).check();
  await strategySelect(page).selectOption("match-heavy");
  const trigger = menuButton(page);
  await trigger.focus();
  await page.keyboard.type("99");
  await expect(pathRows(page).first()).toContainText("99位");
  await trigger.press("Enter");
  await expect(aboutButton(page)).toBeVisible();

  await page.mouse.move(10, 500);
  await page.mouse.wheel(0, 600);
  await expect(trigger).not.toBeInViewport();
  await expect(aboutButton(page)).toBeHidden();
  await page.keyboard.type("62");
  await expect(pathRows(page).first()).toContainText("62位");
});

test("clicking outside dismisses the menu and the modal restores focus on dismissal", async ({
  page,
}) => {
  await page.goto("./");
  await menuButton(page).click();
  await expect(aboutButton(page)).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(aboutButton(page)).toBeHidden();

  const dialog = await openAbout(page);
  await expect(aboutButton(page)).toBeHidden();
  expect(await dialog.evaluate((el) => el.matches(":modal"))).toBe(true);
  await dialog.getByText(/非公式ファンサイト/).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("link").last().focus();
  await page.keyboard.press("Shift+Tab");
  // Native Tab order differs across engines, but focus must stay in the modal.
  await expect(dialog.and(page.locator(":focus-within"))).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(dialog).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
});

test("About scrolls without moving the background path", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 280 });
  await page.goto("./");
  await strategySelect(page).selectOption("match-heavy");
  await rankInput(page).fill("15001");
  await expect(pathRows(page)).toHaveCount(139);
  await page.evaluate(() => window.scrollTo(0, 8));
  await menuButton(page).click();
  const before = await page.evaluate(() => scrollY);
  await aboutButton(page).click();
  const dialog = page.getByRole("dialog");
  await dialog.evaluate((el) => el.scrollTo(0, 0));
  await page.mouse.move(1, 1);
  await page.mouse.wheel(0, 550);
  await dialog.hover();
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => dialog.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

for (const [width, height, colorScheme] of [
  [320, 800, "dark"],
  [740, 240, "light"],
] as const) {
  test(`settings and About can be used at 200% text in a ${width}×${height} viewport`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme });
    await page.goto("./");
    await page.addStyleTag({ content: ":root {font-size:200%}" });
    await menuButton(page).click();
    await expect(page.locator("#header-menu")).toBeInViewport({ ratio: 1 });
    await expectNoHorizontalScroll(page.locator("#header-menu"));
    for (const name of ["ライト", "ダーク", "システム"]) {
      const option = page.getByRole("radio", { name });
      await option.check();
      await expect(option).toBeChecked();
    }
    await aboutButton(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/非公式ファンサイト/)).toBeInViewport({
      ratio: 0.95,
    });
    await expectNoHorizontalScroll(dialog);
    await dialog.getByRole("button", { name: "閉じる" }).click();
    await expect(dialog).toBeHidden();
    await expect(menuButton(page)).toBeFocused();
  });
}

test("About identifies the fan site and opens the portal with Enter", async ({
  page,
}) => {
  const target = "https://1m-lcei.github.io/";
  await page
    .context()
    .route(target, (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
    );
  await page.goto("./");
  const dialog = await openAbout(page);
  await expect(dialog).toContainText("非公式ファンサイト");
  await expect(dialog.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/1m-lcei/kuto-ladder",
  );
  await expect(dialog.getByRole("link", { name: "連絡先" })).toHaveAttribute(
    "href",
    "https://x.com/1m_lcei",
  );
  const popupPromise = page.waitForEvent("popup");
  await dialog.getByRole("link", { name: "ポータルサイト" }).press("Enter");
  const popup = await popupPromise;
  await expect(popup).toHaveURL(target);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
});
