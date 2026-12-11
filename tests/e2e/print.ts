import { expect, type Page } from "playwright/test";
import { extractText } from "unpdf";

const compact = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

export async function expectPathPdf(
  page: Page,
  pdf: Uint8Array,
  start: number,
  about = false,
) {
  const { text } = await extractText(new Uint8Array(pdf));
  const lines = text.flatMap((page) => page.split("\n").map(compact));
  const rows = (await page.locator(".rank-detail").allTextContents()).map(
    compact,
  );
  expect(lines.join("")).toContain(`開始順位${start}最多対戦`);
  expect(rows[0]).toMatch(new RegExp(`^${start}位`));
  expect(lines.filter((line) => /^\d+位/.test(line))).toEqual(rows);
  // Chromium paints the numbered pseudo-elements separately from the rows.
  expect(lines.filter((line) => /^\d+$/.test(line))).toEqual(
    Array.from({ length: rows.length - 1 }, (_, i) => String(i + 1)),
  );

  const body = lines.join("");
  const links = await page
    .locator("#about-dialog a")
    .evaluateAll((anchors: HTMLAnchorElement[]) => anchors.map((a) => a.href));
  for (const part of [
    "このサイトについて",
    "「ブルーアーカイブ」非公式ファンサイトです。",
    ...links,
  ]) {
    expect(body.split(part), part).toHaveLength(about ? 2 : 1);
    if (about)
      expect(body.indexOf(part)).toBeGreaterThan(body.lastIndexOf("1位"));
  }
}
