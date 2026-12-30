import { expect, test } from "playwright/test";

import {
  expectNoHorizontalScroll,
  pathRows,
  rankInput,
  strategySelect,
} from "./helpers";

test("the two-line title fits to the left of the toolbar controls", async ({
  page,
}) => {
  await page.goto("./");
  const bar = page.getByRole("banner");
  const title = bar.getByRole("heading", { level: 1 });
  await expect(title).toHaveAccessibleName("戦術対抗戦 経路ツール");
  await expect(title).toHaveText(/戦術対抗戦\n経路ツール/, {
    useInnerText: true,
  });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const heading = await title.boundingBox();
    const controls = await bar.getByRole("navigation").boundingBox();
    expect(heading!.x + heading!.width).toBeLessThanOrEqual(controls!.x);
    expect((await bar.boundingBox())!.height).toBe(controls!.height);
  }
});

// Exercise both sides of the 360px breakpoint, narrow screens and desktop.
for (const [width, size, colorScheme] of [
  [320, "200%", "dark"],
  [359, "100%", "light"],
  [360, "100%", "dark"],
  [359, "200%", "dark"],
  [360, "200%", "light"],
  [375, "200%", "light"],
  [1280, "100%", "light"],
] as const) {
  test(`rank and strategy remain usable at ${width}px, ${size} text, ${colorScheme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme });
    await page.goto("./");
    await page.evaluate((value) => {
      document.documentElement.style.fontSize = value;
    }, size);
    const input = rankInput(page);
    const select = strategySelect(page);
    const rows = pathRows(page);
    await input.click();
    await input.fill("１５００１");
    await expect(rows.first()).toContainText("15001位");
    await select.click({ trial: true });
    await select.focus();
    await expect(input).toBeInViewport({ ratio: 1 });
    await expect(select).toBeInViewport({ ratio: 1 });
    await expectNoHorizontalScroll(input);
    const initial = await input.boundingBox();
    for (const [strategy, matches, target] of [
      ["match-heavy", 138, 1],
      ["target-second", 23, 2],
      ["efficient", 23, 1],
    ] as const) {
      await select.selectOption(strategy);
      await expect(rows).toHaveCount(matches + 1);
      await expect(rows.last()).toHaveText(`${target}位`);
      await expect(input).toHaveValue("１５００１");
      const current = await input.boundingBox();
      expect(current!.width).toBeCloseTo(initial!.width);
      expect(current!.height).toBeCloseTo(initial!.height);
      await expectNoHorizontalScroll(page.locator("html"));
    }
  });
}

test("keyboard users can tab from rank to strategy and change the path", async ({
  page,
}) => {
  await page.goto("./");
  const input = rankInput(page);
  const select = strategySelect(page);
  await input.fill("13");
  await expect(pathRows(page)).toHaveCount(5);
  await input.press("Tab");
  await expect(select).toBeFocused();
  if (await page.evaluate(() => CSS.supports("appearance", "base-select")))
    await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(select).toHaveValue("match-heavy");
  await expect(page.getByRole("status")).toHaveText("13位から1位まで10戦");
});

test("with motion enabled the longest path can be read to the end", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./");
  await strategySelect(page).selectOption("match-heavy");
  await rankInput(page).fill("15001");
  const rows = pathRows(page);
  await expect(rows).toHaveCount(139);
  const terminal = rows.last().getByText("1位", { exact: true });
  await terminal.scrollIntoViewIfNeeded();
  await expect(terminal).toBeInViewport();
  await expect
    .poll(() =>
      terminal.evaluate((el) => el.checkVisibility({ opacityProperty: true })),
    )
    .toBe(true);
});
