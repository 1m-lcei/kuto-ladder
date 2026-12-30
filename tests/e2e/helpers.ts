import { expect, type Locator, type Page } from "playwright/test";

export const rankInput = (page: Page) =>
  page.getByRole("textbox", { name: "開始順位" });
export const strategySelect = (page: Page) =>
  page.getByRole("combobox", { name: "経路戦略" });
export const pathRows = (page: Page) =>
  page.getByRole("article").getByRole("listitem");
export const quickMode = (page: Page) =>
  page.getByRole("checkbox", { name: "クイック" });
export const menuButton = (page: Page) =>
  page.getByRole("button", { name: "メニュー" });
export const aboutButton = (page: Page) =>
  page.getByRole("button", { name: "このサイトについて" });

export async function openAbout(page: Page) {
  await menuButton(page).click();
  await aboutButton(page).click();
  const dialog = page.getByRole("dialog", { name: "このサイトについて" });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function gotoWithPausedClock(page: Page) {
  await page.clock.install();
  await page.goto("./");
  await page.clock.pauseAt(Date.now() + 1000);
}

// Firefox's fill() sends compositionend itself. Keep the IME session open
// until the test explicitly commits or cancels it.
export async function setComposingValue(input: Locator, value: string) {
  await input.evaluate((el: HTMLInputElement, text) => {
    el.value = text;
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, isComposing: true }),
    );
  }, value);
}

export async function expectNoHorizontalScroll(container: Locator) {
  await expect
    .poll(() => container.evaluate((el) => el.scrollWidth - el.clientWidth))
    .toBeLessThanOrEqual(0);
}

export async function expectIcons(container: Locator) {
  const uses = container.locator("svg:visible use");
  await expect(uses.first()).toBeAttached();
  await expect
    .poll(() =>
      uses.evaluateAll((elements) =>
        elements.every((element) => {
          const use = element as SVGUseElement;
          const box = use.getBBox();
          return (
            box.width > 0 &&
            box.height > 0 &&
            new URL(use.href.baseVal, location.href).pathname ===
              "/kuto-ladder/icons.svg"
          );
        }),
      ),
    )
    .toBe(true);
}
