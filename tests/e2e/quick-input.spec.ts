import { expect, type Page, test } from "playwright/test";

import {
  aboutButton,
  expectIcons,
  expectNoHorizontalScroll,
  gotoWithPausedClock,
  menuButton,
  pathRows,
  quickMode,
  rankInput,
  strategySelect,
} from "./helpers";
import { expectPathPdf } from "./print";

test.use({ hasTouch: true });

const output = (page: Page) => page.getByRole("status", { name: "開始順位" });
const keypad = (page: Page) =>
  page.getByRole("group", { name: "クイック入力" });
const backspace = (page: Page) => page.getByRole("button", { name: "1桁戻す" });
const digit = (page: Page, n: number) =>
  keypad(page).getByRole("button", { name: String(n), exact: true });

test("the final rank stays fully visible after the mobile toolbar collapses", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 360, height: 630 });
  await page.goto("./");
  await quickMode(page).check();
  await strategySelect(page).selectOption("target-second");
  await digit(page, 9).tap();
  await digit(page, 8).tap();
  const terminal = pathRows(page).last();
  await expect(terminal).toHaveText("2位");

  // Simulate the timeline still using the smaller viewport after expansion.
  await page.setViewportSize({ width: 360, height: 694 });
  await page.addStyleTag({
    content: ".rank-step { view-timeline-inset: 0 64px }",
  });
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await expect(terminal).toBeInViewport({ ratio: 1 });
  await expect(terminal).toHaveCSS("opacity", "1");
  await expect(terminal.locator(".rank-detail")).toHaveCSS("opacity", "1");
  await expect
    .poll(() =>
      terminal.evaluate((el) => getComputedStyle(el, "::after").opacity),
    )
    .toBe("1");
});

test.describe("desktop keyboard", () => {
  test.use({ hasTouch: false, viewport: { width: 1280, height: 800 } });

  test("typing works on reload without moving focus, ignoring repeats and navigation keys", async ({
    page,
  }) => {
    await page.goto("./");
    await quickMode(page).check();
    await page.reload();
    await expect(output(page)).toBeVisible();
    await expect(page.locator("body")).toBeFocused();
    await page.keyboard.down("Digit4");
    await page.keyboard.down("Digit4");
    await page.keyboard.up("Digit4");
    await expect(output(page)).toHaveText("4");
    await expect(pathRows(page)).toHaveCount(0);
    // Playwright's keypad emits Home without Shift and the digit with Shift.
    await page.keyboard.press("Numpad7");
    await expect(output(page)).toHaveText("4");
    await page.keyboard.press("Shift+Numpad7");
    await expect(pathRows(page).first()).toContainText("47位");
    await expect(page.locator("body")).toBeFocused();
    await page.keyboard.press("Backspace");
    await expect(output(page)).toHaveText("4");
    await digit(page, 8).click();
    await expect(pathRows(page).first()).toContainText("48位");
    await page.keyboard.press("0");
    await page.keyboard.press("1");
    await page.keyboard.press("0");
    await expect(output(page)).toHaveText("0");
    await page.keyboard.press("7");
    await expect(pathRows(page).first()).toContainText("7位");
  });

  test("shortcuts, IME, native controls and overlays keep their keyboard behavior", async ({
    page,
  }) => {
    await page.goto("./");
    const mode = quickMode(page);
    await mode.press("Space");
    await page.keyboard.press("4");
    await expect(mode).toBeFocused();
    for (const modifier of ["Control", "Alt", "Meta"]) {
      await page.keyboard.press(`${modifier}+5`);
    }
    await mode.dispatchEvent("keydown", { key: "6", isComposing: true });
    await expect(output(page)).toHaveText("4");
    await strategySelect(page).press("2");
    await expect(output(page)).toHaveText("4");
    await menuButton(page).press("Enter");
    await expect(aboutButton(page)).toBeVisible();
    await page.keyboard.press("8");
    await expect(output(page)).toHaveText("4");
    await aboutButton(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Dispatch without invoking WebKit's Backspace history shortcut.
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
    await expect(output(page)).toHaveText("4");
    await page.keyboard.press("Escape");
    await expect(menuButton(page)).toBeFocused();
    await page.keyboard.press("7");
    await expect(output(page)).toHaveText("47");
    await mode.uncheck();
    await page.keyboard.press("2");
    await expect(rankInput(page)).toHaveValue("47");
  });
});

test("touch commits each pair immediately and Backspace corrects one digit", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const url = page.url();
  const mode = quickMode(page);
  await expect(mode).not.toBeChecked();
  await mode.tap();
  await expect(mode).toBeChecked();
  await expect(rankInput(page)).toBeHidden();
  await expectIcons(backspace(page));
  await expect(output(page)).toBeEmpty();
  await digit(page, 4).tap();
  await page.clock.runFor(500);
  await expect(output(page)).toHaveText("4");
  const rows = pathRows(page);
  await expect(rows).toHaveCount(0);
  await digit(page, 7).tap();
  await expect(output(page)).toHaveText("47");
  await expect(page.getByRole("status", { name: "", exact: true })).toHaveText(
    "47位から1位まで7戦",
  );
  const last = await rows.last().elementHandle();
  await backspace(page).tap();
  await expect(output(page)).toHaveText("4");
  await expect(rows).toHaveCount(0);
  await digit(page, 8).tap();
  await expect(rows.first()).toContainText("48位");
  expect(await last.evaluate((el) => el.isConnected)).toBe(true);
  await digit(page, 9).tap();
  await expect(rows).toHaveCount(0);
  await digit(page, 9).tap();
  await expect(rows.first()).toContainText("99位");
  await expect(page.locator("#rank")).not.toBeFocused();
  await expect(page).toHaveURL(url);
});

test("leading zero allows 02 through 09 and disallows 00 and 01", async ({
  page,
}) => {
  await page.goto("./");
  await quickMode(page).press("Space");
  await digit(page, 0).press("Space");
  await expect(digit(page, 0)).toBeFocused();
  for (const n of [0, 1]) {
    await expect(digit(page, n)).toBeDisabled();
    await digit(page, n).press("Enter");
  }
  await expect(output(page)).toHaveText("0");
  await strategySelect(page).selectOption("target-second");
  await digit(page, 2).press("Enter");
  await expect(output(page)).toHaveText("2");
  await expect(page.getByRole("article")).toBeEmpty();
  await backspace(page).tap();
  await digit(page, 7).tap();
  await expect(pathRows(page).last()).toHaveText("2位");
  await backspace(page).tap();
  await backspace(page).tap();
  await expect(backspace(page)).toBeDisabled();
  await expect(pathRows(page)).toHaveCount(0);
});

test("changing strategy and printing use the completed pair without printing the keypad", async ({
  page,
  browserName,
}) => {
  await page.goto("./");
  await quickMode(page).check();
  await digit(page, 0).tap();
  await digit(page, 7).tap();
  await strategySelect(page).selectOption("match-heavy");
  await expect(pathRows(page).first()).toContainText("7位");
  await expect(pathRows(page).last()).toHaveText("1位");
  await page.emulateMedia({ media: "print" });
  await expect(keypad(page)).toBeHidden();
  await expect(quickMode(page)).toBeHidden();
  await expect(backspace(page)).toBeHidden();
  await expect(page.locator(".print-rank")).toHaveText("7");
  if (browserName === "chromium")
    await expectPathPdf(page, await page.pdf(), 7);
  await page.emulateMedia({ media: "screen" });
  await expect(output(page)).toHaveText("7");
});

test("switching to quick input cancels pending parses and keeps the original text", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  const mode = quickMode(page);
  await input.fill("００4７");
  await mode.tap();
  await expect(output(page)).toHaveText("47");
  await mode.tap();
  await expect(input).toHaveValue("００4７");
  await input.fill("123");
  await mode.tap();
  await page.clock.runFor(200);
  await expect(pathRows(page)).toHaveCount(0);
  await mode.tap();
  await expect(input).toHaveValue("123");
  await input.fill("15002");
  await page.clock.runFor(200);
  await expect(page.getByRole("alert")).toBeVisible();
  await mode.tap();
  await expect(page.getByRole("alert")).toBeHidden();
});

test("input mode persists alongside strategy and theme", async ({ page }) => {
  await page.goto("./");
  const mode = quickMode(page);
  await mode.tap();
  await digit(page, 0).tap();
  await digit(page, 7).tap();
  await strategySelect(page).selectOption("target-second");
  await page.getByRole("button", { name: /ダークモード/ }).tap();
  await mode.tap();
  await expect(rankInput(page)).toHaveValue("7");
  await mode.tap();
  await page.reload();
  await expect(mode).toBeChecked();
  await expect(keypad(page)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "night");
  await expect(strategySelect(page)).toHaveValue("target-second");
  await mode.uncheck();
  await page.reload();
  await expect(mode).not.toBeChecked();
  await expect(rankInput(page)).toBeEditable();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("kuto-ladder-config")!),
    ),
  ).toMatchObject({
    version: 1,
    inputMode: "normal",
    strategy: "target-second",
    theme: "dark",
  });
});

test("unknown modes and read-only storage leave both modes usable", async ({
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
  await expect(rankInput(page)).toBeVisible();
  await expect(strategySelect(page)).toHaveValue("target-second");
  await quickMode(page).tap();
  await digit(page, 1).tap();
  await digit(page, 0).tap();
  await expect(pathRows(page).first()).toContainText("10位");
  await quickMode(page).tap();
  await expect(rankInput(page)).toHaveValue("10");
});

for (const [width, size] of [
  [320, "200%"],
  [359, "100%"],
  [360, "200%"],
] as const) {
  test(`two rows of five keys remain usable at ${width}px with ${size} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("./");
    await page.evaluate((value) => {
      document.documentElement.style.fontSize = value;
    }, size);
    await quickMode(page).check();
    const buttons = keypad(page).getByRole("button");
    await expect(buttons).toHaveCount(10);
    const rows = await buttons.evaluateAll((keys) =>
      keys.map((key) => Math.round(key.getBoundingClientRect().top)),
    );
    expect(new Set(rows).size).toBe(2);
    expect(rows.filter((y) => y === rows[0])).toHaveLength(5);
    await expectNoHorizontalScroll(page.locator("html"));
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
      await digit(page, n).tap();
    }
    await expect(pathRows(page).first()).toContainText("90位");
  });
}
