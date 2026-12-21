// Import Third-party Dependencies
import type { Page } from "@playwright/test";

// Import Internal Dependencies
import {
  SAMPLE_DOCUMENT,
  caretAt,
  expect,
  mountEditable,
  test
} from "./fixtures.ts";

interface Box {
  left: number;
  top: number;
  width: number;
}

function showMark(
  page: Page,
  anchor: number,
  head: number
): Promise<void> {
  return page.evaluate(([from, to]) => {
    const view = document.querySelector("jolly-markdown");
    if (view !== null) {
      view.marks = [{ label: "Bob", color: "rgb(200, 0, 0)", anchor: from, head: to }];
    }
  }, [anchor, head]);
}

function textBox(
  page: Page,
  selector: string,
  start: number,
  end: number
): Promise<Box> {
  return page.evaluate(([query, from, to]) => {
    const text = document.querySelector("jolly-markdown")?.shadowRoot?.querySelector(query)?.firstChild;
    const range = document.createRange();
    if (text) {
      range.setStart(text, from);
      range.setEnd(text, to);
    }
    const { left, top, width } = range.getBoundingClientRect();

    return { left, top, width };
  }, [selector, start, end] as const);
}

test("a mark shows a named caret at its source offset, and a tint over its selection", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);
  const inEmphasis = SAMPLE_DOCUMENT.indexOf("paragraph") + 4;

  await showMark(page, inEmphasis, inEmphasis);

  const caret = view.locator(".marks .caret");
  await expect(caret).toHaveText("Bob");
  await expect(view.locator(".marks .selection")).toHaveCount(0);
  const expected = await textBox(page, "p em", 4, 4);
  const shown = await caret.boundingBox();
  expect(shown?.x).toBeCloseTo(expected.left, 0);
  expect(shown?.y).toBeCloseTo(expected.top, 0);

  const second = SAMPLE_DOCUMENT.indexOf("Second");
  await showMark(page, second + 6, second);

  const selection = view.locator(".marks .selection");
  await expect(selection).toHaveCount(1);
  const selected = await textBox(page, "p:nth-of-type(2)", 0, 6);
  const tinted = await selection.boundingBox();
  expect(tinted?.x).toBeCloseTo(selected.left, 0);
  expect(tinted?.width).toBeCloseTo(selected.width, 0);
  expect((await caret.boundingBox())?.x).toBeCloseTo(selected.left, 0);
});

test("a mark stays on its text when the article is edited above it", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);
  const typed = "More. ";
  const last = SAMPLE_DOCUMENT.indexOf("Last") + 4;
  await showMark(page, last, last);
  await expect(view.locator(".marks .caret")).toHaveCount(1);

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "Home");
  await page.keyboard.type(typed);
  await showMark(page, last + typed.length, last + typed.length);

  await expect.poll(async() => (await view.locator(".marks .caret").boundingBox())?.x)
    .toBeCloseTo((await textBox(page, "p:last-of-type", 4, 4)).left, 0);
});

test("moving the caret and selecting announce the selection in source offsets", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);
  await page.evaluate(() => {
    const harness = window as unknown as { selected: number[]; };
    document.querySelector("jolly-markdown")?.addEventListener("markdown-select", ({ anchor, head }) => {
      harness.selected = [anchor, head];
    });
  });
  function selected(): Promise<number[] | undefined> {
    return page.evaluate(() => (window as unknown as { selected?: number[]; }).selected);
  }
  const start = SAMPLE_DOCUMENT.indexOf("First");
  const end = SAMPLE_DOCUMENT.indexOf("Second") - 2;

  await caretAt(page, view.locator("p", { hasText: "First" }), "End");
  await expect.poll(selected).toEqual([end, end]);

  await page.keyboard.press("Shift+Home");
  await expect.poll(selected).toEqual([end, start]);

  await caretAt(page, view.locator("li", { hasText: "two" }), "End");
  await expect.poll(selected).toEqual([
    SAMPLE_DOCUMENT.indexOf("two") + 3,
    SAMPLE_DOCUMENT.indexOf("two") + 3
  ]);
});
