import { expect, type Page, test } from "playwright/test";

import { expectIcons } from "./helpers";
import { expectPathPdf } from "./print";

test.use({ hasTouch: true });

function digit(page: Page, n: number) {
  return page.getByRole("button", { name: String(n), exact: true });
}

test.describe("desktop keyboard", () => {
  test.use({ hasTouch: false, viewport: { width: 1280, height: 800 } });

  test("quick input works on page load without focusing or moving to a control", async ({
    page,
  }) => {
    await page.goto("./");
    await page.locator("#input-mode").check();
    await page.reload();
    const output = page.locator("#quick-rank");
    const first = page.locator(".rank-number").first();
    await expect(output).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    await page.keyboard.down("Digit4");
    await page.keyboard.down("Digit4");
    await page.keyboard.up("Digit4");
    await expect(output).toHaveText("4");
    await expect(page.locator("#result")).toBeEmpty();
    // Playwright's keypad emits Home without Shift and the digit with Shift.
    await page.keyboard.press("Numpad7");
    await expect(output).toHaveText("4");
    await page.keyboard.press("Shift+Numpad7");
    await expect(first).toHaveText("47位");
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);

    await page.keyboard.press("Backspace");
    await expect(output).toHaveText("4");
    await digit(page, 8).click();
    await expect(first).toHaveText("48位");
    await page.keyboard.press("0");
    await page.keyboard.press("1");
    await page.keyboard.press("0");
    await expect(output).toHaveText("0");
    await page.keyboard.press("7");
    await expect(first).toHaveText("7位");
  });

  test("shortcuts, IME, native controls and overlays keep their keyboard behavior", async ({
    page,
  }) => {
    await page.goto("./");
    const mode = page.locator("#input-mode");
    const output = page.locator("#quick-rank");
    await mode.press("Space");
    await page.keyboard.press("4");
    await expect(mode).toBeFocused();
    await expect(output).toHaveText("4");
    for (const modifier of ["Control", "Alt", "Meta"]) {
      await page.keyboard.press(`${modifier}+5`);
    }
    await mode.dispatchEvent("keydown", { key: "6", isComposing: true });
    await expect(output).toHaveText("4");
    await page.locator("select").press("2");
    await expect(output).toHaveText("4");
    await page.locator("#menu-trigger").press("Enter");
    await expect(page.locator("#header-menu")).toBeVisible();
    await page.keyboard.press("8");
    await expect(output).toHaveText("4");
    await page.locator("#about-trigger").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Check that Backspace is left to the browser without navigating back in WebKit.
    expect(
      await dialog.evaluate((el) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Backspace",
            bubbles: true,
            cancelable: true,
          }),
        ),
      ),
    ).toBe(true);
    await page.keyboard.press("9");
    await expect(output).toHaveText("4");
    await page.keyboard.press("Escape");
    await expect(page.locator("#menu-trigger")).toBeFocused();
    await page.keyboard.press("7");
    await expect(output).toHaveText("47");
    await mode.uncheck();
    await page.keyboard.press("2");
    await expect(output).toHaveText("47");
    await expect(page.locator("#rank")).toHaveValue("47");
  });
});

test("empty digits match the normal placeholder in both themes", async ({
  page,
}) => {
  await page.goto("./");
  const mode = page.getByRole("checkbox", { name: "クイック" });
  const slots = page.locator("#quick-rank span");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      colorScheme === "dark" ? "night" : "emerald",
    );
    await mode.uncheck();
    const [text, placeholder] = await page
      .locator("#rank")
      .evaluate((el) => [
        getComputedStyle(el).color,
        getComputedStyle(el, "::placeholder").color,
      ]);
    await mode.check();
    await expect(slots.first()).toHaveCSS("border-bottom-color", placeholder);
    await digit(page, 4).tap();
    await expect(slots.first()).toHaveCSS("color", text);
    await expect(slots.last()).toHaveCSS("border-bottom-color", placeholder);
  }
});

test("pairs commit immediately without focus or a timeout, including repeated digits", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("./");
  await page.clock.pauseAt(Date.now() + 1000);
  const url = page.url();
  const quick = page.getByRole("checkbox", { name: "クイック", exact: true });
  await expect(quick).not.toBeChecked();
  await page.locator('label[for="input-mode"]').tap();
  await expect(quick).toBeChecked();
  await expect(page.locator("#rank")).toBeHidden();
  await expectIcons(page, "#backspace");
  const output = page.locator("#quick-rank");
  await expect(output).toHaveText("");
  await expect(output.locator("span:empty")).toHaveCount(2);
  const first = page.locator(".rank-number").first();
  await digit(page, 4).tap();
  await page.clock.runFor(500);
  await expect(output.locator("span").first()).toHaveText("4");
  await expect(output.locator("span").last()).toBeEmpty();
  await expect(page.locator("#result")).toBeEmpty();
  await digit(page, 7).tap();
  await expect(output).toHaveText("47");
  await expect(first).toHaveText("47位");
  await expect(page.locator("#path-summary")).toHaveText("47位から1位まで7戦");
  const last = await page.locator(".rank-step").last().elementHandle();
  await page.getByRole("button", { name: "1桁戻す" }).tap();
  await expect(output.locator("span").first()).toHaveText("4");
  await expect(output.locator("span").last()).toBeEmpty();
  await digit(page, 8).tap();
  await expect(first).toHaveText("48位");
  expect(await last?.evaluate((el) => el.isConnected)).toBe(true);
  await digit(page, 2).tap();
  await expect(page.locator("#path-summary")).toBeEmpty();
  await digit(page, 2).tap();
  await expect(first).toHaveText("22位");
  await expect(page.locator("#rank")).not.toBeFocused();
  await expect(page).toHaveURL(url);
});

test("single digits, corrections, strategy changes and print use the completed rank", async ({
  page,
  browserName,
}) => {
  await page.goto("./");
  await page.getByRole("checkbox", { name: "クイック" }).press("Space");
  await digit(page, 0).press("Space");
  await expect(digit(page, 0)).toBeFocused();
  for (const n of [0, 1]) {
    await expect(digit(page, n)).toBeDisabled();
    await digit(page, n).press("Enter");
  }
  await expect(page.locator("#quick-rank span").first()).toHaveText("0");
  await page.locator("select").selectOption("target-second");
  await digit(page, 2).press("Enter");
  await expect(page.locator("#quick-rank")).toHaveText("2");
  await expect(page.locator("#result")).toBeEmpty();
  await page.locator("#backspace").tap();
  await digit(page, 7).tap();
  await expect(page.locator(".rank-number").last()).toHaveText("2位");
  await page.locator("select").selectOption("match-heavy");
  await expect(page.locator(".rank-number").first()).toHaveText("7位");
  await expect(page.locator(".rank-number").last()).toHaveText("1位");
  await page.emulateMedia({ media: "print" });
  await expect(
    page
      .locator(".quick-mode, #quick-entry, #quick-keys")
      .filter({ visible: true }),
  ).toHaveCount(0);
  await expect(page.locator(".print-rank")).toHaveText("7");
  if (browserName === "chromium")
    await expectPathPdf(page, await page.pdf(), 7);
  await page.emulateMedia({ media: "screen" });
  await page.locator("#backspace").tap();
  await page.locator("#backspace").tap();
  await expect(page.locator("#backspace")).toBeDisabled();
  await expect(page.locator("#result")).toBeEmpty();
});

test("mode changes cancel pending parses and preserve compatible values and preferences", async ({
  page,
}) => {
  await page.goto("./");
  const input = page.locator("#rank");
  const mode = page.locator("#input-mode");
  await input.fill("００4７");
  await mode.tap();
  await expect(page.locator("#quick-rank")).toHaveText("47");
  await mode.tap();
  await expect(input).toHaveValue("００4７");
  await input.fill("123");
  await mode.tap();
  await expect(page.locator("#result")).toBeEmpty();
  await mode.tap();
  await expect(input).toHaveValue("123");
  await input.fill("15002");
  await expect(page.locator("#rank-hint")).toBeVisible();
  await mode.tap();
  await expect(page.locator("#rank-hint")).toBeHidden();
  await digit(page, 0).tap();
  await digit(page, 7).tap();
  await page.locator("select").selectOption("target-second");
  await page.locator("#theme-toggle").tap();
  await expect(page.locator(".rank-number").first()).toHaveText("7位");
  await mode.tap();
  await expect(input).toHaveValue("7");
  await mode.tap();
  await page.reload();
  await expect(mode).toBeChecked();
  await expect(page.locator("#quick-keys")).toBeVisible();
  await expect(page.locator("#load-error")).toBeHidden();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(page.locator("select")).toHaveValue("target-second");
  await mode.uncheck();
  await page.reload();
  await expect(mode).not.toBeChecked();
  await expect(input).toBeEnabled();
  await expect(input).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("kuto-ladder-config")!),
    ),
  ).toEqual({
    version: 1,
    inputMode: "normal",
    strategy: "target-second",
    theme: "dark",
  });
});

test("unknown modes and blocked storage leave both modes usable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "kuto-ladder-config",
      JSON.stringify({
        version: 1,
        inputMode: "other",
        strategy: "target-second",
      }),
    );
    Storage.prototype.setItem = () => {
      throw new Error("read only");
    };
  });
  await page.goto("./");
  await expect(page.locator("#rank")).toBeVisible();
  await expect(page.locator("select")).toHaveValue("target-second");
  await page.locator("#input-mode").tap();
  await digit(page, 1).tap();
  await digit(page, 0).tap();
  await expect(page.locator(".rank-number").first()).toHaveText("10位");
  await page.locator("#input-mode").tap();
  await expect(page.locator("#rank")).toHaveValue("10");
});

test("the two rows stay fixed at the mobile breakpoint and double text size", async ({
  page,
}) => {
  await page.goto("./");
  const mode = page.locator("#input-mode");
  const keys = page.locator("#quick-keys button");
  const boxes = () =>
    keys.evaluateAll((buttons) =>
      buttons.map((key) => key.getBoundingClientRect().toJSON()),
    );
  for (const size of ["100%", "200%"]) {
    await page.evaluate(
      (value) => (document.documentElement.style.fontSize = value),
      size,
    );
    for (const width of [320, 359, 360, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await mode.uncheck();
      const normal = await page.locator("#rank").boundingBox();
      await mode.check();
      const quick = await page.locator("#quick-entry").boundingBox();
      expect(quick!.height).toBeCloseTo(normal!.height, 2);
      expect(quick!.y).toBeCloseTo(normal!.y, 2);
      const positions = await boxes();
      expect(positions).toHaveLength(10);
      expect(new Set(positions.map((key) => key.y)).size).toBe(2);
      for (const key of positions) {
        expect(key.height).toBeCloseTo(normal!.height, 2);
        expect(key.width).toBeGreaterThanOrEqual(44);
        expect(key.left).toBeGreaterThanOrEqual(0);
        expect(key.right).toBeLessThanOrEqual(width);
      }
      await digit(page, 4).tap();
      expect(await boxes()).toEqual(positions);
      await digit(page, 7).tap();
      await page.locator("select").selectOption("match-heavy");
      expect(await boxes()).toEqual(positions);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.locator("select").selectOption("efficient");
    }
    await page.locator("#theme-toggle").tap();
  }
});
