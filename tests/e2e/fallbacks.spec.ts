import { expect, test } from "playwright/test";

import {
  aboutButton,
  menuButton,
  openAbout,
  pathRows,
  rankInput,
  strategySelect,
} from "./helpers";

test("without Popover the inline settings work and focus returns to About", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });
  await page.goto("./");
  await expect(menuButton(page)).toBeHidden();
  await page.getByRole("button", { name: /モードに切り替える/ }).press("Tab");
  await expect(page.getByRole("radio", { checked: true })).toBeFocused();
  await page.getByRole("radio", { name: "ダーク" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await aboutButton(page).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "閉じる" }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(aboutButton(page)).toBeFocused();
});

test("without closedBy, only an uninterrupted click on the backdrop dismisses About", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "closedBy");
  });
  await page.goto("./");
  // Disable native light dismissal as well as its feature detection.
  await page
    .locator("dialog")
    .evaluate((el) => el.setAttribute("closedby", "closerequest"));
  const dialog = await openAbout(page);
  await dialog.getByText(/非公式ファンサイト/).click();
  await page.mouse.down();
  await page.mouse.move(1, 1, { steps: 5 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();

  const backdrop = { clientX: 1, clientY: 1, pointerId: 1 };
  await dialog.dispatchEvent("pointerdown", backdrop);
  await dialog.dispatchEvent("pointerup", { ...backdrop, pointerId: 2 });
  await expect(dialog).toBeVisible();
  await dialog.dispatchEvent("pointercancel", backdrop);
  await dialog.dispatchEvent("pointerup", backdrop);
  await expect(dialog).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(dialog).toBeHidden();
  await expect(menuButton(page)).toBeFocused();
});

test("without anchor positioning the menu stays reachable after resizing and scrolling", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (property: string, value?: string) =>
      property === "position-area"
        ? false
        : value === undefined
          ? supports(property)
          : supports(property, value);
  });
  await page.goto("./");
  await page.addStyleTag({
    content:
      "#header-menu[popover] {position-area:none;} :root {font-size:200%;}",
  });
  await rankInput(page).fill("15001");
  await expect(pathRows(page).first()).toBeVisible();
  await menuButton(page).click();
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const scroll of [40, 0]) {
      await page.evaluate((y) => window.scrollTo(0, y), scroll);
      await expect(page.locator("#header-menu")).toBeInViewport({ ratio: 1 });
      await aboutButton(page).click({ trial: true });
    }
  }
  await page.keyboard.press("Escape");
  await expect(aboutButton(page)).toBeHidden();
});

test("without :has(), validation, theme selection and printing About remain usable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (condition: string, value?: string) =>
      value === undefined
        ? !condition.includes(":has(") && supports(condition)
        : supports(condition, value);
  });
  await page.route("**/*.css", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replaceAll(":has(", ":unsupported-has("),
    });
  });
  await page.goto("./");
  const input = rankInput(page);
  const hint = page.getByRole("alert");
  await input.fill("15002");
  await expect(hint).toBeVisible();
  await input.dispatchEvent("compositionstart");
  await expect(hint).toBeHidden();
  await input.dispatchEvent("compositionend");
  await expect(hint).toBeVisible();
  await input.fill("２");
  await expect(hint).toBeHidden();
  await expect(pathRows(page)).toHaveCount(2);

  await menuButton(page).click();
  await page.getByRole("radio", { name: "ダーク" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await aboutButton(page).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-about")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.keyboard.press("Escape");
  await expect(menuButton(page)).toBeFocused();
});

for (const mode of ["reduced motion", "no CSS enhancements"]) {
  test(`strategy, full results and menu work with ${mode}`, async ({
    page,
  }) => {
    if (mode === "no CSS enhancements") {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      // CSS.supports overrides cannot disable stylesheet feature queries.
      await page.route("**/*.css", async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: (await response.text()).replace(
            /@supports[^{}]+/g,
            "@supports (unsupported-feature: none)",
          ),
        });
      });
    }
    await page.goto("./");
    const select = strategySelect(page);
    await select.selectOption("match-heavy");
    await rankInput(page).fill("15001");
    const rows = pathRows(page);
    await expect(rows).toHaveCount(139);
    const result = page.getByRole("article");
    expect(
      await result.evaluate((el) => el.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await expect(rows.last()).toHaveText("1位");
    await select.selectOption("target-second");
    await expect(rows.last()).toHaveText("2位");
    await menuButton(page).click();
    await expect(aboutButton(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(aboutButton(page)).toBeHidden();
  });
}
