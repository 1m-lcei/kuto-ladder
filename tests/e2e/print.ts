import { expect, type Page } from "playwright/test";
import { extractText } from "unpdf";

import { pathRows } from "./helpers";

const compact = (text: string) => text.normalize("NFKC").replace(/\s/g, "");

export async function expectPathPdf(
  page: Page,
  pdf: Uint8Array,
  start: number,
  about = false,
) {
  const { text } = await extractText(new Uint8Array(pdf));
  const printed = text.join("\n").normalize("NFKC");
  const body = compact(printed);
  const rows = await pathRows(page).allTextContents();
  expect(body).toContain(`開始順位${start}最多対戦`);
  expect(compact(rows[0])).toMatch(new RegExp(`^${start}位`));
  // PDF text extraction can merge lines and emit match numbers separately.
  const ranks = (value: string) => value.match(/\d+(?=\s*位)/g);
  expect(ranks(printed)).toEqual(ranks(rows.join(" ")));
  const markers = printed
    .replace(/開始順位\s*\d+/, "")
    .split(/\s+/)
    .filter((word) => /^\d+$/.test(word));
  expect(markers).toEqual(
    Array.from({ length: rows.length - 1 }, (_, i) => String(i + 1)),
  );

  const dialog = page.locator("dialog");
  const description = await dialog.locator("h2, p").allTextContents();
  const links = await dialog
    .locator("a")
    .evaluateAll((anchors: HTMLAnchorElement[]) => anchors.map((a) => a.href));
  expect(body).not.toContain("閉じる");
  expect(body).not.toContain("システム");
  for (const part of [...description, ...links].map(compact)) {
    expect(body.split(part), part).toHaveLength(about ? 2 : 1);
    if (about)
      expect(body.indexOf(part)).toBeGreaterThan(body.lastIndexOf("1位"));
  }
}
