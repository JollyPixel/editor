// Import Third-party Dependencies
import type {
  Locator,
  Page
} from "@playwright/test";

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
const kTable = "| a | b |\n| --- | --- |\n| 1 | 2 |";

async function mountEditable(
  page: Page,
  markdown: string
): Promise<Locator> {
  await page.evaluate(async(initial) => {
    const module = "/src/panes/markdown/MarkdownView.ts";
    await import(module);
    const view = document.createElement("jolly-markdown");
    view.id = "visual";
    view.style.cssText = "position:fixed;inset:0;z-index:100;overflow:auto;padding:24px;background:#fff";
    document.body.append(view);
    view.markdown = initial;
    view.editable = true;
    const harness = window as unknown as { edited: string; steps: string[]; };
    harness.edited = initial;
    harness.steps = [];
    view.addEventListener("markdown-edit", ({ edit }) => {
      harness.edited = edit.applyTo(harness.edited);
      view.markdown = harness.edited;
    });
    view.addEventListener("markdown-history", ({ step }) => harness.steps.push(step));
  }, markdown);

  return page.locator("jolly-markdown#visual");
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

async function caretAt(
  page: Page,
  line: Locator,
  key: "Home" | "End"
): Promise<void> {
  await line.click();
  await page.keyboard.press(key);
}

test("typing in a rendered paragraph edits only its Markdown", async({ page }) => {
  const source = `${kDocument.replace("- one\n- two", "* one\n* two")}\n\n\n<!-- kept -->\n\nEnd.\n`;
  const view = await mountEditable(page, source);

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "End");
  await page.keyboard.type(" More *text*");
  await caretAt(page, view.locator("li", { hasText: "two" }), "End");
  await page.keyboard.type("!");

  await expect.poll(() => edited(page)).toBe(
    source
      .replace("Second paragraph.", "Second paragraph. More \\*text\\*")
      .replace("* two", "* two!")
  );
});

test("a selection spans blocks: marking, typing over and deleting it", async({ page }) => {
  const view = await mountEditable(page, "One here.\n\nTwo here.\n\n- three\n\nFour.");

  await caretAt(page, view.locator("p", { hasText: "One" }), "Home");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+End");
  await page.keyboard.press("Control+b");
  await expect.poll(() => edited(page)).toBe("**One here.**\n\n**Two here.**\n\n- three\n\nFour.");

  await page.keyboard.type("Over");
  await expect.poll(async() => (await edited(page)).replaceAll("**", "")).toBe("Over\n\n- three\n\nFour.");

  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  await expect.poll(() => edited(page)).toBe("");
  await page.keyboard.type("Again");
  await expect.poll(async() => (await edited(page)).replaceAll("**", "")).toBe("Again");
});

test("Enter splits a paragraph, and Backspace joins any block to the one above", async({ page }) => {
  const view = await mountEditable(page, kDocument);

  await caretAt(page, view.locator("p", { hasText: "Last paragraph." }), "End");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toBe(kDocument);
  await page.keyboard.type("Added below.");
  await expect.poll(() => edited(page)).toBe(`${kDocument}\n\nAdded below.`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe(
    kDocument.replace("Last paragraph.", "Last paragraph.Added below.")
  );

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe(
    kDocument.replace("- two\n\nLast paragraph.", "- twoLast paragraph.Added below.")
  );
});

test("the toolbar follows the caret, marks the selection and changes the block type", async({ page }) => {
  const view = await mountEditable(page, kDocument);
  const style = view.locator("jolly-markdown-toolbar .style");

  await caretAt(page, view.locator("h1"), "End");
  await expect(style).toContainText("Heading 1");
  await caretAt(page, view.locator("li", { hasText: "two" }), "End");
  await expect(view.getByRole("button", { name: "Bulleted list" })).toHaveAttribute("aria-pressed", "true");

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "Home");
  await page.keyboard.press("Control+Shift+ArrowRight");
  await view.getByRole("button", { name: "Bold (Ctrl+B)" }).click();
  await expect.poll(() => edited(page)).toContain("**Second** paragraph.");
  await expect(view.getByRole("button", { name: "Bold (Ctrl+B)" })).toHaveAttribute("aria-pressed", "true");

  await style.click();
  await view.getByRole("menuitemcheckbox", { name: "Heading 2" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n## **Second** paragraph.\n\n");
  await expect(style).toContainText("Heading 2");
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await expect.poll(() => edited(page)).toContain("\n\n## **Second** paragraph.!\n\n");

  await view.getByRole("button", { name: "Quote" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n> **Second** paragraph.!\n\n");
  await view.getByRole("button", { name: "Quote" }).click();
  await expect.poll(() => edited(page)).toContain("\n\n**Second** paragraph.!\n\n");
});

test("a list button gathers the selected blocks, and takes one item back out", async({ page }) => {
  const view = await mountEditable(page, "One\n\nTwo\n\nThree");

  await view.locator("p", { hasText: "One" }).click();
  await page.keyboard.press("Control+a");
  await view.getByRole("button", { name: "Numbered list" }).click();
  await expect.poll(() => edited(page)).toBe("1. One\n2. Two\n3. Three");

  await view.locator("li", { hasText: "Two" }).click();
  await view.getByRole("button", { name: "Numbered list" }).click();
  await expect.poll(() => edited(page)).toBe("1. One\n\nTwo\n\n3. Three");
});

test("changing the type of a selection keeps its tables, HTML, rules and code", async({ page }) => {
  const others = [
    kTable,
    "<div align=\"center\">Hi</div>",
    "---",
    "- a\n\n  ```ts\n  x\n  ```",
    "~~~ts\ny\n~~~"
  ].join("\n\n");
  const view = await mountEditable(page, `One\n\n${others}\n\nTwo`);

  await view.locator("p", { hasText: "One" }).click();
  await page.keyboard.press("Control+a");
  await view.getByRole("button", { name: "Quote" }).click();
  await expect.poll(() => edited(page)).toBe(`> One\n\n${others}\n\n> Two`);
  await view.getByRole("button", { name: "Numbered list" }).click();
  await expect.poll(() => edited(page)).toBe(`1. One\n\n${others}\n\n1. Two`);
});

test("a view moved in the page stays editable, and one made read-only drops its tools", async({ page }) => {
  const view = await mountEditable(page, "One.");

  await view.evaluate((element) => document.body.prepend(element));
  await caretAt(page, view.locator("p", { hasText: "One." }), "End");
  await page.keyboard.type(" Two.");
  await expect.poll(() => edited(page)).toBe("One. Two.");
  await expect(view.locator("jolly-markdown-toolbar")).toHaveCount(1);

  await view.evaluate((element: HTMLElementTagNameMap["jolly-markdown"]) => {
    element.editable = false;
  });
  await expect(view.locator("jolly-markdown-toolbar")).toHaveCount(0);
  await expect(view.locator("article")).not.toHaveAttribute("contenteditable", "true");
  await expect(view.locator("p")).toHaveText("One. Two.");
});

test("typed markers start a heading, a list, a quote and a code block", async({ page }) => {
  await mountEditable(page, "");
  await page.locator("jolly-markdown#visual article").click();

  await page.keyboard.type("## Title");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("1. first");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("> said");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("```ts");
  await page.keyboard.press("Enter");
  await page.keyboard.type("const a = 1;");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- a;");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("A # stays - as typed.");

  await expect.poll(() => edited(page)).toBe([
    "## Title",
    "- one\n- two",
    "1. first",
    "> said",
    "```ts\nconst a = 1;\n- a;\n```",
    "A # stays - as typed."
  ].join("\n\n"));
});

test("Backspace takes back a marker typed by mistake", async({ page }) => {
  await mountEditable(page, "");
  await page.locator("jolly-markdown#visual article").click();

  for (const marker of ["# ", "- ", "> "]) {
    await page.keyboard.type(marker);
    await expect.poll(() => edited(page)).toBe(marker.trim());
    await page.keyboard.press("Backspace");
    await expect.poll(() => edited(page)).toBe("");
  }
  await page.keyboard.type("Text");
  await expect.poll(() => edited(page)).toBe("Text");
});

test("code is edited in place, with its language, and colored again once left", async({ page }) => {
  const view = await mountEditable(page, kDocument);

  await caretAt(page, view.locator("pre code"), "End");
  await expect(view.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeDisabled();
  await page.keyboard.press("Enter");
  await page.keyboard.type("return *x*;");
  await expect.poll(() => edited(page)).toContain("```ts\nconst x = 1;\nreturn *x*;\n```");

  await view.locator("p", { hasText: "Second paragraph." }).click();
  await expect(view.locator("pre .token-keyword", { hasText: "return" })).toBeVisible();

  await view.getByRole("textbox", { name: "Code language" }).fill("js");
  await expect.poll(() => edited(page)).toContain("```js\nconst x = 1;\nreturn *x*;\n```");
});

test("a table is selected as a whole, and edited as Markdown source", async({ page }) => {
  const view = await mountEditable(page, `Before.\n\n${kTable}\n\nAfter.`);
  const source = view.getByRole("textbox", { name: "Markdown source" });

  await expect(view.getByRole("button", { name: "Edit source" })).toBeHidden();
  await view.locator("td").first().click();
  await view.getByRole("button", { name: "Edit source" }).click();
  await expect(source).toHaveValue(kTable);
  await source.press("Control+End");
  await page.keyboard.type("\n| 3 | 4 |");
  await expect.poll(() => edited(page)).toBe(`Before.\n\n${kTable}\n| 3 | 4 |\n\nAfter.`);
  await remoteEdit(page, (await edited(page)).replace("Before", "Earlier"));
  await expect(source).toBeFocused();

  await view.locator("p", { hasText: "After." }).click();
  await expect(source).toHaveCount(0);
  await expect(view.locator("td")).toHaveCount(4);

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toContain("| 3 | 4 |");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe("Earlier.\n\nAfter.");
});

test("a list holding a code block opens as Markdown source", async({ page }) => {
  const list = "- one\n\n  ```ts\n  const x = 1;\n  ```\n- two";
  const view = await mountEditable(page, list);

  await view.locator("li", { hasText: "two" }).click();
  await page.keyboard.press("Enter");
  const source = view.getByRole("textbox", { name: "Markdown source" });
  await expect(source).toHaveValue(list);
  await source.press("Control+End");
  await page.keyboard.type(" more");

  await expect.poll(() => edited(page)).toBe(`${list} more`);

  await source.press("Escape");
  await view.locator("li", { hasText: "two" }).click();
  await page.keyboard.press("Delete");
  await expect.poll(() => edited(page)).toBe("");
});

test("another peer's edit keeps the caret, in its block or in another", async({ page }) => {
  const view = await mountEditable(page, kDocument);

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "End");
  await page.keyboard.type(" A");
  await remoteEdit(page, `Intro.\n\n${await edited(page)}`.replace("Last", "Final"));
  await page.keyboard.type("B");
  await remoteEdit(page, (await edited(page)).replace("Second", "The second"));
  await page.keyboard.type("C");

  await expect.poll(() => edited(page)).toBe(
    `Intro.\n\n${kDocument}`
      .replace("Second paragraph.", "The second paragraph. ABC")
      .replace("Last", "Final")
  );

  await page.keyboard.press("Enter");
  await remoteEdit(page, (await edited(page)).replace("Intro", "Opening"));
  await page.keyboard.type("New");
  await expect.poll(() => edited(page)).toContain("paragraph. ABC\n\nNew\n\n```ts");
});

test("Ctrl+Shift+K links the selection, then edits and removes the link", async({ page }) => {
  const view = await mountEditable(page, kDocument);
  const address = view.getByRole("textbox", { name: "Link address" });

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "End");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("Control+Shift+k");
  await address.fill("https://example.org");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toContain("\n\n[Second paragraph.](https://example.org)\n\n");

  await page.keyboard.press("Control+Shift+k");
  await expect(address).toHaveValue("https://example.org");
  await address.fill("https://example.net");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toContain("\n\n[Second paragraph.](https://example.net)\n\n");

  await page.keyboard.press("Control+Shift+k");
  await view.getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => edited(page)).toBe(kDocument);
});

test("pasted text comes in without its formatting", async({ page }) => {
  const view = await mountEditable(page, "Start.\n\n```\ncode\n```");
  async function paste(
    text: string
  ): Promise<void> {
    await view.evaluate((element, pasted) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", pasted);
      clipboardData.setData("text/html", `<h1>${pasted}</h1>`);
      element.shadowRoot?.querySelector("article")?.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true })
      );
    }, text);
  }

  await caretAt(page, view.locator("p", { hasText: "Start." }), "End");
  await paste(" one\r\n\r\ntwo");
  await expect.poll(() => edited(page)).toBe("Start. one\n\ntwo\n\n```\ncode\n```");

  await caretAt(page, view.locator("pre code"), "End");
  await paste("\na\n  b");
  await expect.poll(() => edited(page)).toBe("Start. one\n\ntwo\n\n```\ncode\na\n  b\n```");
});

test("Ctrl+Z and Ctrl+Y ask the document for its history", async({ page }) => {
  const view = await mountEditable(page, kDocument);

  await view.locator("h1").click();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+y");
  await page.keyboard.press("Control+Shift+z");

  expect(await page.evaluate(() => (window as unknown as { steps: string[]; }).steps)).toEqual([
    "undo",
    "redo",
    "redo"
  ]);
});
