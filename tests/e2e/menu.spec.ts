// biome-ignore-all lint/style/noNonNullAssertion: The static application owns these elements.
import assert from "node:assert/strict";
import { expect, test } from "playwright/test";
import { capture, expectIcons } from "./helpers";

test("Tab leaves the menu in either direction without obscuring focus", async ({
  page,
}) => {
  await page.goto("./");
  const trigger = page.locator("#menu-trigger");
  const menu = page.locator("#header-menu");
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await trigger.press("Enter");
    await page.keyboard.press("Tab");
    await expect(menu.locator("input:checked")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#about-trigger")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#rank")).toBeFocused();
    await expect(menu).toBeHidden();
    await page.keyboard.press("Tab");
    await expect(page.locator("select")).toBeFocused();
  }

  await trigger.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(trigger).toBeFocused();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#theme-toggle")).toBeFocused();
  await expect(menu).toBeHidden();
  await trigger.press("Enter");
  await page.mouse.click(1, 1);
  await expect(menu).toBeHidden();
});

test("About scrolls independently of the full path", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 280 });
  await page.goto("./");
  await page.locator("select").selectOption("match-heavy");
  await page.locator("#rank").fill("15001");
  await page.locator(".rank-step").first().waitFor();
  const trigger = page.locator("#menu-trigger");
  await page.evaluate(() => window.scrollTo(0, 8));
  await trigger.click();
  const background = () =>
    page.evaluate(() => [window.scrollY, document.body.clientWidth]);
  const before = await background();
  await page.locator("#about-trigger").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.evaluate((el) => el.scrollTo(0, 0));
  await page.mouse.move(1, 1);
  await page.mouse.wheel(0, 550);
  await dialog.hover();
  await page.mouse.wheel(0, 120);
  await expect
    .poll(() => dialog.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await background()).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await background()).toEqual(before);
});

test("anchor fallback follows resize and scroll at 200% text", async ({
  page: fallback,
  baseURL,
}) => {
  const url = baseURL!;

  await fallback.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (property: string, value?: string) =>
      property === "position-area"
        ? false
        : value === undefined
          ? supports(property)
          : supports(property, value);
  });
  await fallback.goto(url);
  await fallback.addStyleTag({
    content:
      "#header-menu[popover] {position-area:none;} :root {font-size:200%;}",
  });
  await fallback.locator("#rank").fill("15001");
  await fallback.locator(".rank-step").first().waitFor();
  await fallback.locator("#menu-trigger").click();
  await fallback.locator("#header-menu").waitFor({ state: "visible" });
  for (const width of [375, 320, 375]) {
    await fallback.setViewportSize({ width, height: 800 });
    for (const scroll of [0, 40]) {
      await fallback.evaluate((y) => window.scrollTo(0, y), scroll);
      await fallback.waitForFunction(() => {
        const rect = document
          .querySelector("#header-menu")!
          .getBoundingClientRect();
        const trigger = document
          .querySelector("#menu-trigger")!
          .getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= document.documentElement.clientWidth + 1 &&
          rect.top >= 0 &&
          rect.bottom <= document.documentElement.clientHeight + 1 &&
          Math.abs(rect.top - trigger.bottom) < 1
        );
      });
    }
  }
  await fallback.keyboard.press("Escape");
  await fallback.locator("#header-menu").waitFor({ state: "hidden" });
});

test("menu stays within a short viewport at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 240 });
  await page.goto("./");
  await page.addStyleTag({ content: ":root {font-size:200%}" });
  await page.locator("#menu-trigger").click();
  const menu = page.locator("#header-menu");
  await expect(menu).toBeInViewport({ ratio: 1 });
  await page.locator("#about-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("#menu-trigger")).toBeFocused();
});

test("ordinary settings and focus return without Popover", async ({
  page: ordinary,
  baseURL,
}) => {
  const url = baseURL!;

  await ordinary.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });
  await ordinary.goto(url);
  assert.equal(await ordinary.locator("#menu-trigger").isVisible(), false);
  assert.equal(
    await ordinary.locator('#header-menu input[type="radio"]:visible').count(),
    3,
  );
  assert(await ordinary.locator("#about-trigger").isVisible());
  await ordinary.locator("#theme-toggle").focus();
  await ordinary.keyboard.press("Tab");
  assert(
    await ordinary
      .locator("#header-menu input:checked")
      .evaluate((el) => el === document.activeElement),
  );
  await ordinary.locator("#about-trigger").click();
  await ordinary.locator("#about-dialog").waitFor({ state: "visible" });
  await ordinary.getByRole("button", { name: "閉じる" }).press("Enter");
  await expect(ordinary.locator("#about-dialog")).toBeHidden();
  await expect(ordinary.locator("#about-trigger")).toBeFocused();
});

test("menu and About layout, dismissal and focus return", async ({
  page: settings,
  baseURL,
}, testInfo) => {
  const url = baseURL!;
  await settings.goto(url);
  for (const dark of [false, true]) {
    for (const width of [320, 359, 360, 375, 768]) {
      for (const size of ["100%", "200%"]) {
        await settings.setViewportSize({ width, height: 800 });
        await settings.evaluate((size) => {
          document.documentElement.style.fontSize = size;
        }, size);
        await settings.locator("#menu-trigger").click();
        await settings
          .locator(`input[name="theme"][value="${dark ? "dark" : "light"}"]`)
          .check();
        const segments = await settings
          .locator(".theme-options")
          .evaluate((el) => {
            const labels = [...el.querySelectorAll("label")];
            const menu = document.querySelector("#header-menu")!;
            const bounds = menu.getBoundingClientRect();
            return {
              fits:
                bounds.left >= 0 &&
                bounds.right <= document.documentElement.clientWidth + 1 &&
                menu.scrollWidth <= menu.clientWidth,
              boxes: labels.map((label) =>
                label.getBoundingClientRect().toJSON(),
              ),
              readable: labels.every(
                (label) => label.scrollWidth <= label.clientWidth,
              ),
            };
          });
        assert(
          segments.fits && segments.readable,
          JSON.stringify({ dark, width, size, segments }),
        );
        for (const box of segments.boxes) {
          assert(Math.abs(box.top - segments.boxes[0]!.top) < 1);
          assert(Math.abs(box.width - segments.boxes[0]!.width) < 1);
          assert(box.height >= 32);
        }
        if (width === 375) {
          await capture(
            settings,
            testInfo,
            `menu-${dark ? "night" : "emerald"}-${size}.png`.replace(
              ".png",
              "",
            ),
          );
        }
        assert.equal(await settings.locator("#header-menu a").count(), 0);
        await settings.locator("#about-trigger").click();
        const dialog = settings.locator("#about-dialog");
        await dialog.waitFor({ state: "visible" });
        await settings.waitForFunction(
          () =>
            document.querySelector<HTMLImageElement>(".about-icon")!.complete,
        );
        assert(await dialog.evaluate((el) => el.matches(":modal")));
        assert.equal(await settings.locator("#header-menu").isVisible(), false);
        await expect(dialog).toContainText(
          "「ブルーアーカイブ」非公式ファンサイトです。",
          { useInnerText: true },
        );
        assert.equal(
          await settings
            .getByRole("dialog", { name: "このサイトについて" })
            .count(),
          1,
        );
        assert.equal(await dialog.locator(".about-links a").count(), 3);
        const portal = dialog.locator(".about-links a").first();
        await expect(portal).toHaveAccessibleName("ポータルサイト");
        await expect(portal).toHaveAttribute(
          "href",
          "https://1m-lcei.github.io/",
        );
        await expect(portal).toHaveAttribute("target", "_blank");
        await expect(portal).toHaveAttribute("rel", "noopener noreferrer");
        await portal.focus();
        await expect(portal).toBeFocused();
        await expectIcons(settings, ".about-links");
        const glyphs = await dialog
          .locator(".about-links use")
          .evaluateAll((uses) =>
            uses.map((use) => {
              const { width, height } = (use as SVGUseElement).getBBox();
              return { width, height };
            }),
          );
        assert(
          glyphs[0]!.width >=
            Math.max(glyphs[1]!.width, glyphs[2]!.width) * 0.95 &&
            glyphs[0]!.height >=
              Math.max(glyphs[1]!.height, glyphs[2]!.height) * 0.88,
          JSON.stringify(glyphs),
        );
        const layout = await dialog.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const icon = el.querySelector<HTMLImageElement>("img")!;
          const image = icon.getBoundingClientRect();
          const description = el.querySelector(".about-description")!;
          const divider = el.querySelector("hr")!.getBoundingClientRect();
          const links = el
            .querySelector(".about-links")!
            .getBoundingClientRect();
          return {
            width: rect.width,
            right: rect.right,
            left: rect.left,
            overflow: el.scrollWidth > el.clientWidth,
            imageLoaded: icon.naturalWidth > 0,
            iconFirst: icon.parentElement!.firstElementChild === icon,
            center: Math.abs(
              (image.left + image.right) / 2 - (rect.left + rect.right) / 2,
            ),
            imagePath: new URL(icon.src).pathname,
            descriptionScale:
              Number.parseFloat(getComputedStyle(description).fontSize) /
              Number.parseFloat(getComputedStyle(el).fontSize),
            beforeDivider:
              divider.top - description.getBoundingClientRect().bottom,
            afterDivider: links.top - divider.bottom,
            halfRem:
              Number.parseFloat(
                getComputedStyle(document.documentElement).fontSize,
              ) / 2,
          };
        });
        assert(
          !layout.overflow && layout.left >= 0 && layout.right <= width,
          JSON.stringify({ dark, width, size, layout }),
        );
        assert(layout.imageLoaded && layout.iconFirst && layout.center < 10);
        assert.equal(layout.imagePath, "/kuto-ladder/favicon.svg");
        assert(Math.abs(layout.descriptionScale - 0.8) < 0.01);
        assert(Math.abs(layout.beforeDivider - layout.halfRem) < 1);
        assert(Math.abs(layout.afterDivider - layout.halfRem) < 1);
        if (width === 375) {
          await capture(
            settings,
            testInfo,
            `about-${dark ? "night" : "emerald"}-${size}.png`.replace(
              ".png",
              "",
            ),
          );
        }
        await dialog.locator(".about-icon").click();
        assert(await dialog.isVisible());
        await dialog.locator(".about-links a").last().focus();
        await settings.keyboard.press("Shift+Tab");
        assert(
          await dialog.evaluate((el) => el.contains(document.activeElement)),
        );
        if (size === "100%") await settings.keyboard.press("Escape");
        else await settings.mouse.click(1, 1);
        await dialog.waitFor({ state: "hidden" });
        await settings.waitForFunction(
          () =>
            document.activeElement === document.querySelector("#menu-trigger"),
        );
        assert.equal(settings.url(), url);
      }
    }
  }
});

test("About portal link opens with Enter", async ({ page, baseURL }) => {
  const target = "https://1m-lcei.github.io/";
  await page.context().route(target, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html>",
    }),
  );
  await page.goto(baseURL!);
  await page.locator("#menu-trigger").click();
  await page.locator("#about-trigger").click();
  const portal = page.getByRole("dialog").getByRole("link", {
    name: "ポータルサイト",
  });
  await portal.focus();
  await expect(portal).toBeFocused();
  const popupPromise = page.waitForEvent("popup");
  await page.keyboard.press("Enter");
  const popup = await popupPromise;
  await expect(popup).toHaveURL(target);
  await popup.close();
});

test("About light dismiss without native closedBy support", async ({
  page: noLightDismiss,
  baseURL,
}) => {
  const url = baseURL!;

  await noLightDismiss.addInitScript(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "closedBy");
  });
  await noLightDismiss.goto(url);
  // Disable native light dismiss as well as its feature-detection property.
  await noLightDismiss.locator("#about-dialog").evaluate((el) => {
    el.setAttribute("closedby", "closerequest");
  });
  await noLightDismiss.locator("#menu-trigger").click();
  await noLightDismiss.locator("#about-trigger").click();
  const fallbackDialog = noLightDismiss.locator("#about-dialog");
  await fallbackDialog.locator(".about-icon").click();
  await fallbackDialog.click({ position: { x: 20, y: 20 } });
  assert(await fallbackDialog.isVisible());
  await noLightDismiss.mouse.down();
  await noLightDismiss.mouse.move(1, 1, { steps: 5 });
  await noLightDismiss.mouse.up();
  await expect(fallbackDialog).toBeVisible();

  const backdrop = { clientX: 1, clientY: 1, pointerId: 1 };
  await fallbackDialog.dispatchEvent("pointerdown", backdrop);
  await fallbackDialog.dispatchEvent("pointerup", {
    ...backdrop,
    pointerId: 2,
  });
  await expect(fallbackDialog).toBeVisible();
  await fallbackDialog.dispatchEvent("pointercancel", backdrop);
  await fallbackDialog.dispatchEvent("pointerup", backdrop);
  await expect(fallbackDialog).toBeVisible();
  await noLightDismiss.mouse.click(1, 1);
  await fallbackDialog.waitFor({ state: "hidden" });
  await noLightDismiss.waitForFunction(
    () => document.activeElement === document.querySelector("#menu-trigger"),
  );
  await noLightDismiss.close();
});
