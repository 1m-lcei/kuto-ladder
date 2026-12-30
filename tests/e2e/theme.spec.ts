import { expect, type Page, test } from "playwright/test";

import { menuButton, pathRows, rankInput, strategySelect } from "./helpers";

const labels = { system: "システム", light: "ライト", dark: "ダーク" } as const;
type Preference = keyof typeof labels;

const themeToggle = (page: Page) =>
  page.getByRole("button", { name: /モードに切り替える/ });

async function expectTheme(page: Page, scheme: "light" | "dark") {
  const root = page.locator("html");
  await expect(root).toHaveAttribute(
    "data-theme",
    scheme === "dark" ? "night" : "emerald",
  );
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute(
    "content",
    scheme,
  );

  // Compare the browser UI color with the actual page, regardless of palette.
  const colors = await page
    .locator('meta[name="theme-color"]')
    .evaluateAll((metas: HTMLMetaElement[]) => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = getComputedStyle(
        document.documentElement,
      ).backgroundColor;
      const surface = context.fillStyle;
      const metadata = metas.map(({ content }) => {
        if (!CSS.supports("color", content)) return content;
        context.fillStyle = content;
        return context.fillStyle;
      });
      return { surface, metadata };
    });
  expect(new Set(colors.metadata)).toEqual(new Set([colors.surface]));
}

async function chooseTheme(page: Page, preference: Preference) {
  await menuButton(page).click();
  await page.getByRole("radio", { name: labels[preference] }).check();
  await page.keyboard.press("Escape");
}

test("system follows the OS while explicit choices stay fixed", async ({
  page,
}) => {
  await page.goto("./");
  await expectTheme(page, "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expectTheme(page, "dark");
  await chooseTheme(page, "light");
  await expectTheme(page, "light");
  await page.emulateMedia({ colorScheme: "light" });
  await chooseTheme(page, "dark");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.emulateMedia({ colorScheme: "light" });
  await expectTheme(page, "dark");
  await page.reload();
  await expectTheme(page, "dark");
  await chooseTheme(page, "system");
  await expectTheme(page, "light");
});

for (const [system, initial, next, displayed] of [
  ["light", "system", "dark", "dark"],
  ["light", "light", "dark", "dark"],
  ["light", "dark", "system", "light"],
  ["dark", "system", "light", "light"],
  ["dark", "dark", "light", "light"],
  ["dark", "light", "system", "dark"],
] as const) {
  test(`toggle on a ${system} OS saves ${next} from ${initial}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.goto("./");
    await chooseTheme(page, initial);
    await expect(themeToggle(page)).toHaveAccessibleName(
      `${labels[displayed]}モードに切り替える`,
    );
    await themeToggle(page).click();
    await expectTheme(page, displayed);
    await page.reload();
    await expectTheme(page, displayed);
    await menuButton(page).click();
    await expect(page.getByRole("radio", { name: labels[next] })).toBeChecked();
  });
}

test("arrow keys change the focused theme and Tab moves on to About", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", forcedColors: "active" });
  await page.goto("./");
  await menuButton(page).press("Enter");
  await page.keyboard.press("Tab");
  const theme = page.getByRole("group", { name: "テーマ" });
  await expect(theme.getByRole("radio", { name: "システム" })).toBeFocused();
  for (const [key, name, rendered] of [
    ["ArrowRight", "ライト", "emerald"],
    ["ArrowRight", "ダーク", "night"],
    ["ArrowLeft", "ライト", "emerald"],
    ["ArrowLeft", "システム", "night"],
  ]) {
    await page.keyboard.press(key);
    const choice = theme.getByRole("radio", { name });
    await expect(choice).toBeChecked();
    await expect(choice).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", rendered);
  }
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "このサイトについて" }),
  ).toBeFocused();
});

for (const [stored, expected, scheme] of [
  ["emerald", "light", "light"],
  ["night", "dark", "dark"],
  ["light", "light", "light"],
  ["dark", "dark", "dark"],
  ["system", "system", "dark"],
  ["invalid", "system", "dark"],
] as const) {
  test(`stored theme ${stored} agrees before and after module initialization`, async ({
    page,
  }) => {
    const colorScheme = expected === "dark" ? "light" : "dark";
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(
      (theme) =>
        localStorage.setItem(
          "kuto-ladder-config",
          JSON.stringify({ version: 1, theme }),
        ),
      stored,
    );
    await page.route("**/*.js", (route) => route.abort());
    await page.goto("./");
    await expectTheme(page, scheme);
    await page.unroute("**/*.js");
    await page.reload();
    await expectTheme(page, scheme);
    await menuButton(page).click();
    await expect(
      page.getByRole("radio", { name: labels[expected] }),
    ).toBeChecked();
  });
}

for (const config of [
  "{",
  "null",
  '{"version":1,"theme":"bad","strategy":"bad"}',
  '{"version":2,"theme":"night","strategy":"match-heavy","inputMode":"quick"}',
]) {
  test(`malformed settings recover: ${config}`, async ({ page }) => {
    await page.addInitScript(
      (value) => localStorage.setItem("kuto-ladder-config", value),
      config,
    );
    await page.goto("./");
    await expect(strategySelect(page)).toHaveValue("efficient");
    await expectTheme(page, "light");
    await rankInput(page).fill("123");
    await expect(pathRows(page).first()).toContainText("123位");
  });
}

test("unavailable storage leaves all controls working", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked storage");
      },
    }),
  );
  await page.goto("./");
  await themeToggle(page).click();
  await expectTheme(page, "dark");
  await rankInput(page).fill("2");
  await expect(pathRows(page)).toHaveCount(2);
  await strategySelect(page).selectOption("target-second");
  await expect(pathRows(page)).toHaveCount(0);
});
