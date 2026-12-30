import { expect, test } from "playwright/test";

import { calculatePath } from "../reference/rankCalculator";
import { referenceData } from "../reference/rankData";
import {
  gotoWithPausedClock,
  pathRows,
  rankInput,
  setComposingValue,
  strategySelect,
} from "./helpers";

const data = referenceData();

test("history navigation and reload render restored form values", async ({
  page,
  browserName,
}) => {
  await page.goto("./");
  const input = rankInput(page);
  const rows = pathRows(page);
  await strategySelect(page).selectOption("target-second");
  await input.fill("０1２3");
  await expect(rows.first()).toContainText("123位");
  await page.goto("./favicon.svg");
  await page.goBack();
  await expect(input).toHaveValue("０1２3");
  await expect(rows.first()).toContainText("123位");
  await expect(rows.last()).toHaveText("2位");

  // Firefox restores form values on reload as well as history navigation.
  if (browserName === "firefox") {
    await input.fill("15001");
    await page.reload();
    await expect(input).toHaveValue("15001");
    await expect(rows.first()).toContainText("15001位");
  }
});

test("the empty form offers a numeric keyboard without reporting an error", async ({
  page,
}) => {
  await page.goto("./");
  const input = rankInput(page);
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await expect(input).toHaveAccessibleDescription(/2.*15001.*整数/);
  await expect(page.getByRole("form")).toHaveJSProperty("noValidate", true);
  await expect(input).toHaveValue("");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await input.evaluate((el) => el.matches(":user-invalid"))).toBe(false);
});

test("valid ranks are normalized for calculation and kept verbatim in the field", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  for (const [value, rank] of [
    ["2", 2],
    ["１５００１", 15001],
    ["00０２", 2],
    ["1２3", 123],
    ["15001", 15001],
  ] as const) {
    await input.fill(value);
    await page.clock.runFor(200);
    await expect(input).toHaveValue(value);
    await expect(input).toBeFocused();
    expect(await input.evaluate((el) => el.matches(":valid")), value).toBe(
      true,
    );
    await expect(pathRows(page).first()).toHaveText(
      new RegExp(`^\\s*${rank}位`),
    );
    await expect(page.getByRole("alert")).toHaveCount(0);
  }
});

test("an unfinished rank does not flash an error between keystrokes", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  const hint = page.getByRole("alert");
  await input.press("1");
  await page.clock.runFor(199);
  await expect(hint).toHaveCount(0);
  await expect(input).toHaveAttribute("aria-invalid", "false");
  await input.press("5");
  await page.clock.runFor(200);
  await expect(hint).toHaveCount(0);
  await expect(pathRows(page).first()).toContainText("15位");

  await input.press("Backspace");
  await page.clock.runFor(200);
  await expect(hint).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.press("5");
  await expect(hint).toHaveCount(0);
  await expect(input).toHaveAttribute("aria-invalid", "false");
});

test("invalid edits clear stale results, explain the range and allow correction", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  const rows = pathRows(page);
  const hint = page.getByRole("alert");
  await input.fill("13");
  await page.clock.runFor(200);
  await expect(rows.first()).toContainText("13位");
  for (const value of [
    "1",
    "１５００２",
    "000",
    "2.5",
    "2e2",
    "+2",
    " 2",
    "２x",
    "②",
    "9".repeat(400),
  ]) {
    await input.fill(value);
    await page.clock.runFor(200);
    expect(
      await input.evaluate(
        (el: HTMLInputElement) => el.validity.patternMismatch,
      ),
      value,
    ).toBe(true);
    await expect(input).toHaveValue(value);
    await expect(hint).toContainText(/2.*15001.*整数/);
    await expect(rows).toHaveCount(0);
    await expect(page.getByRole("status")).toBeEmpty();
  }
  await input.clear();
  await page.clock.runFor(200);
  await expect(hint).toHaveCount(0);
  await expect(rows).toHaveCount(0);
  await input.fill("２");
  await page.clock.runFor(200);
  await expect(rows.last()).toHaveText("1位");
  await expect(hint).toHaveCount(0);
});

test("each edit restarts the 200 ms delay while strategy uses the last parsed rank", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  const summary = page.getByRole("status");
  await input.fill("13");
  await page.clock.runFor(100);
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await page.clock.runFor(99);
  await expect(summary).toBeEmpty();
  await page.clock.runFor(1);
  await expect(summary).toHaveText("13位から1位まで4戦");

  await input.fill("15");
  await page.clock.runFor(100);
  await input.fill("15001");
  await strategySelect(page).selectOption("match-heavy");
  await page.clock.runFor(199);
  await expect(summary).toHaveText("13位から1位まで10戦");
  await page.clock.runFor(1);
  await expect(summary).toHaveText("15001位から1位まで138戦");
});

test("IME composition suspends parsing and validation feedback until composition ends", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  const rows = pathRows(page);
  const hint = page.getByRole("alert");
  await input.fill("123");
  await page.clock.runFor(200);
  await input.fill("124");
  await page.clock.runFor(100);
  await input.dispatchEvent("compositionstart");
  await setComposingValue(input, "１");
  await page.clock.runFor(500);
  await expect(hint).toHaveCount(0);
  await strategySelect(page).selectOption("target-second");
  await expect(rows.first()).toContainText("123位");
  await expect(rows.last()).toHaveText("2位");
  await input.dispatchEvent("compositionend", { data: "１" });
  await page.clock.runFor(199);
  await expect(hint).toHaveCount(0);
  await expect(rows.first()).toContainText("123位");
  await page.clock.runFor(1);
  await expect(hint).toBeVisible();
  await expect(rows).toHaveCount(0);
});

test("cancelling IME restores the previous entry without showing an error", async ({
  page,
}) => {
  await gotoWithPausedClock(page);
  const input = rankInput(page);
  await input.fill("123");
  await page.clock.runFor(200);
  await input.dispatchEvent("compositionstart");
  await setComposingValue(input, "未確定");
  await page.clock.runFor(200);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(pathRows(page).first()).toContainText("123位");
  await setComposingValue(input, "123");
  await input.dispatchEvent("compositionend", { data: "" });
  await page.clock.runFor(200);
  await expect(pathRows(page).first()).toContainText("123位");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const strategy of ["efficient", "match-heavy", "target-second"] as const) {
  test(`${strategy} lists every rank and available opponent range in order`, async ({
    page,
  }) => {
    await page.goto("./");
    await strategySelect(page).selectOption(strategy);
    const target = strategy === "target-second" ? 2 : 1;
    const rows = pathRows(page);
    for (const rank of [15001, 100, 13, 2]) {
      await rankInput(page).fill(String(rank));
      const path = calculatePath(rank, strategy, data[strategy]);
      if (!path.length) {
        await expect(page.getByRole("article")).toBeEmpty();
        await expect(page.getByRole("status")).toBeEmpty();
        continue;
      }
      const steps = path.map(({ currentRank, nextRankRange: [max, min] }) => {
        const ranks =
          max === min ? [currentRank, min] : [currentRank, min, max];
        return new RegExp(`^\\D*${ranks.join("位\\D*")}位\\D*$`);
      });
      await expect(rows).toHaveText([...steps, `${target}位`]);
      await expect(page.getByRole("status")).toHaveText(
        `${rank}位から${target}位まで${path.length}戦`,
      );
      await expect(page.getByRole("status").getByRole("list")).toHaveCount(0);
    }
  });
}

test("editing a long path reuses unchanged rows and Enter keeps focus on the page", async ({
  page,
}) => {
  await page.goto("./");
  const url = page.url();
  const input = rankInput(page);
  const rows = pathRows(page);
  await strategySelect(page).selectOption("match-heavy");
  await input.fill("15001");
  await expect(rows).toHaveCount(139);
  const unchanged = await rows.nth(1).elementHandle();
  await input.fill("15000");
  await expect(rows.first()).toContainText("15000位");
  expect(
    await rows.nth(1).evaluate((row, previous) => row === previous, unchanged),
  ).toBe(true);
  await expect(input).toBeFocused();
  await input.press("Enter");
  await expect(page).toHaveURL(url);
  await expect(input).toHaveValue("15000");
  await expect(input).toBeFocused();
});

test("render failures replace stale results with an alert and the next edit recovers", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./");
  const input = rankInput(page);
  const rows = pathRows(page);
  await input.fill("15001");
  await expect(rows.first()).toBeVisible();
  await page.evaluate(() => {
    const template =
      document.querySelector<HTMLTemplateElement>("#path-step")!.content;
    template.cloneNode = () => {
      Reflect.deleteProperty(template, "cloneNode");
      throw new Error("test rendering failure");
    };
  });
  await input.fill("100");
  await expect(page.getByRole("alert")).toContainText("test rendering failure");
  await expect(page.getByRole("status")).toBeEmpty();
  await expect(rows).toHaveCount(0);
  await input.fill("2");
  await expect(rows.last()).toHaveText("1位");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});
