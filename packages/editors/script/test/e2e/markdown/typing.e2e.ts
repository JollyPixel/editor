// Import Internal Dependencies
import {
  SAMPLE_DOCUMENT,
  caretAt,
  edited,
  expect,
  mountEditable,
  paste,
  remoteEdit,
  test
} from "./fixtures.ts";

test("typing in a rendered paragraph edits only its Markdown", async({ page }) => {
  const source = `${SAMPLE_DOCUMENT.replace("- one\n- two", "* one\n* two")}\n\n\n<!-- kept -->\n\nEnd.\n`;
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
  const view = await mountEditable(page, SAMPLE_DOCUMENT);

  await caretAt(page, view.locator("p", { hasText: "Last paragraph." }), "End");
  await page.keyboard.press("Enter");
  await expect.poll(() => edited(page)).toBe(SAMPLE_DOCUMENT);
  await page.keyboard.type("Added below.");
  await expect.poll(() => edited(page)).toBe(`${SAMPLE_DOCUMENT}\n\nAdded below.`);

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe(
    SAMPLE_DOCUMENT.replace("Last paragraph.", "Last paragraph.Added below.")
  );

  await page.keyboard.press("Home");
  await page.keyboard.press("Backspace");
  await expect.poll(() => edited(page)).toBe(
    SAMPLE_DOCUMENT.replace("- two\n\nLast paragraph.", "- twoLast paragraph.Added below.")
  );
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

test("another peer's edit keeps the caret, in its block or in another", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);

  await caretAt(page, view.locator("p", { hasText: "Second paragraph." }), "End");
  await page.keyboard.type(" A");
  await remoteEdit(page, `Intro.\n\n${await edited(page)}`.replace("Last", "Final"));
  await page.keyboard.type("B");
  await remoteEdit(page, (await edited(page)).replace("Second", "The second"));
  await page.keyboard.type("C");

  await expect.poll(() => edited(page)).toBe(
    `Intro.\n\n${SAMPLE_DOCUMENT}`
      .replace("Second paragraph.", "The second paragraph. ABC")
      .replace("Last", "Final")
  );

  await page.keyboard.press("Enter");
  await remoteEdit(page, (await edited(page)).replace("Intro", "Opening"));
  await page.keyboard.type("New");
  await expect.poll(() => edited(page)).toContain("paragraph. ABC\n\nNew\n\n```ts");
});

test("pasted text comes in without its formatting", async({ page }) => {
  const view = await mountEditable(page, "Start.\n\n```\ncode\n```");

  await caretAt(page, view.locator("p", { hasText: "Start." }), "End");
  await paste(view, " one\r\n\r\ntwo");
  await expect.poll(() => edited(page)).toBe("Start. one\n\ntwo\n\n```\ncode\n```");

  await caretAt(page, view.locator("pre code"), "End");
  await paste(view, "\na\n  b");
  await expect.poll(() => edited(page)).toBe("Start. one\n\ntwo\n\n```\ncode\na\n  b\n```");
});

test("pasting several lines is one edit", async({ page }) => {
  const view = await mountEditable(page, "Start.\n\nEnd.");

  await caretAt(page, view.locator("p", { hasText: "Start." }), "End");
  const edits = await view.evaluate((element) => {
    let count = 0;
    element.addEventListener("markdown-edit", () => count++);
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", " one\ntwo\nthree");
    element.shadowRoot?.querySelector("article")?.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true })
    );

    return count;
  });

  expect(edits).toBe(1);
  expect(await edited(page)).toBe("Start. one\n\ntwo\n\nthree\n\nEnd.");
});

test("Ctrl+Z and Ctrl+Y ask the document for its history", async({ page }) => {
  const view = await mountEditable(page, SAMPLE_DOCUMENT);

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
