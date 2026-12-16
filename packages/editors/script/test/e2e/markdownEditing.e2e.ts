// Import Third-party Dependencies
import type { Page } from "@playwright/test";

// Import Internal Dependencies
import {
  expect,
  test
} from "./fixtures.ts";

// CONSTANTS
const kDocument = [
  "# Title",
  "First *paragraph* with a [link](https://example.com).",
  "Second paragraph.",
  "```ts\nconst x = 1;\n```",
  "- one\n- two",
  "Last paragraph."
].join("\n\n");

async function mountEditable(
  page: Page,
  markdown: string
): Promise<void> {
  await page.evaluate(async(initial) => {
    const module = "/src/panes/markdown/MarkdownView.ts";
    await import(module);
    const view = document.createElement("jolly-markdown");
    view.id = "visual";
    view.style.cssText = "position:fixed;inset:0;z-index:100;overflow:auto;padding:24px;background:#fff";
    document.body.append(view);
    view.markdown = initial;
    view.editable = true;
    const harness = window as unknown as { edited: string; };
    harness.edited = initial;
    view.addEventListener("markdown-edit", ({ edit }) => {
      harness.edited = edit.applyTo(harness.edited);
      view.markdown = harness.edited;
    });
  }, markdown);
}

function edited(
  page: Page
): Promise<string> {
  return page.evaluate(() => (window as unknown as { edited: string; }).edited);
}

function remoteEdit(
  page: Page,
  markdown: string
): Promise<void> {
  return page.evaluate((next) => {
    const view = Array.from(document.querySelectorAll("jolly-markdown"))
      .find((element) => element.id === "visual");
    (window as unknown as { edited: string; }).edited = next;
    if (view !== undefined) {
      view.markdown = next;
    }
  }, markdown);
}

test("typing in a rendered paragraph edits only its Markdown", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" More *text*");

  await expect.poll(() => edited(page)).toBe(
    kDocument.replace("Second paragraph.", "Second paragraph. More \\*text\\*")
  );
});

test("Enter splits a paragraph and a new block takes what follows", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("p", { hasText: "Last paragraph." }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Added below.");
  await expect.poll(() => edited(page)).toBe(`${kDocument}\n\nAdded below.`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe(
    kDocument.replace("Last paragraph.", "Last paragraph.Added below.")
  );
});

test("the format bar marks the selection and changes the block type", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
  await view.getByRole("button", { name: "Bold (Ctrl+B)" }).click();
  await expect.poll(() => edited(page)).toContain("**Second** paragraph.");

  await view.getByRole("button", { name: "Heading 2" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n## **Second** paragraph.\n\n");
  await expect(view.locator("h2[contenteditable]")).toBeFocused();
});

test("code blocks open as Markdown source", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("pre").click();
  const source = view.getByRole("textbox", { name: "Markdown source" });
  await expect(source).toHaveValue("```ts\nconst x = 1;\n```");
  await source.press("Control+End");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await page.keyboard.type(" // one");

  await expect.poll(() => edited(page)).toContain("const x = 1; // one\n```");
  await page.keyboard.press("Escape");
  await expect(view.locator("pre")).toContainText("// one");
});

test("a list holding a code block opens as Markdown source", async({ page }) => {
  const list = "- one\n\n  ```ts\n  const x = 1;\n  ```\n- two";
  await mountEditable(page, list);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("li", { hasText: "two" }).click();
  const source = view.getByRole("textbox", { name: "Markdown source" });
  await expect(source).toHaveValue(list);
  await source.press("Control+End");
  await page.keyboard.type(" more");

  await expect.poll(() => edited(page)).toBe(`${list} more`);
});

test("an edit elsewhere keeps the caret in the block being typed in", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" A");
  await remoteEdit(page, `Intro.\n\n${await edited(page)}`.replace("Last", "Final"));
  await page.keyboard.type("B");

  await expect.poll(() => edited(page)).toBe(
    `Intro.\n\n${kDocument}`
      .replace("Second paragraph.", "Second paragraph. AB")
      .replace("Last", "Final")
  );
  await expect(view.locator("p", { hasText: "Final paragraph." })).toBeVisible();
});

test("arrows at a block's edge move to its neighbours, and Ctrl+K links the selection", async({ page }) => {
  await mountEditable(page, kDocument);
  const view = page.locator("jolly-markdown#visual");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  const source = view.getByRole("textbox", { name: "Markdown source" });
  await expect(source).toBeFocused();
  await expect(source).toHaveValue("```ts\nconst x = 1;\n```");

  await page.keyboard.press("ArrowLeft");
  const paragraph = view.locator("p[contenteditable]");
  await expect(paragraph).toHaveText("Second paragraph.");
  await expect(paragraph).toBeFocused();

  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Control+k");
  await view.getByRole("textbox", { name: "Link address" }).fill("https://example.org");
  await page.keyboard.press("Enter");

  await expect.poll(() => edited(page)).toContain("\n\n[Second paragraph.](https://example.org)\n\n");
});
