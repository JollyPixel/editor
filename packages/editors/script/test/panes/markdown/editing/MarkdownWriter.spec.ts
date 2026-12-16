// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { MarkdownWriter } from "#src/panes/markdown/editing/MarkdownWriter.ts";

function rendered(
  markdown: string
): Element {
  const container = document.createElement("div");
  container.innerHTML = marked.parse(markdown, { async: false });
  const element = container.firstElementChild;
  assert.ok(element !== null, `"${markdown}" renders no element`);

  return element;
}

describe("MarkdownWriter.canWrite", () => {
  test("refuses a list or quote holding a block it would flatten", () => {
    for (const markdown of [
      "- one\n\n  ```ts\n  const a = 1;\n  ```\n- two",
      "- one\n  - nested\n\n    ```\n    code\n    ```",
      "- | a |\n  | - |\n  | b |",
      "- > quoted",
      "- # Title",
      "> ```ts\n> const a = 1;\n> ```",
      "> one\n>\n> ---"
    ]) {
      assert.equal(MarkdownWriter.canWrite(rendered(markdown)), false, markdown);
    }
  });

  test("accepts text, nested lists and quoted headings", () => {
    for (const markdown of [
      "Hello `code`.",
      "- one\n  - `nested`\n- two",
      "> # Title\n>\n> Quoted\n>\n> - item"
    ]) {
      assert.equal(MarkdownWriter.canWrite(rendered(markdown)), true, markdown);
    }
  });
});

describe("MarkdownWriter.block", () => {
  test("writes back the Markdown each block was rendered from", () => {
    for (const markdown of [
      "Hello **world** and *you*.",
      "A [link](https://jollypixel.dev \"Home\") and `code`.",
      "Line one\\\nline two",
      "Soft\nbreak",
      "Escaped \\* star, \\[brackets\\] and snake_case.",
      "~~gone~~ and ![logo](images/logo.png)",
      "Code with a ``tick ` inside``.",
      "# Title",
      "### Small *title*",
      "- one\n- two\n  - nested\n- three",
      "1. first\n2. second",
      "- [ ] todo\n- [x] done",
      "> Quoted\n>\n> Second paragraph"
    ]) {
      assert.equal(MarkdownWriter.block(rendered(markdown), markdown), markdown);
    }
  });

  test("keeps the bullet of the original list", () => {
    const markdown = "* one\n* two";

    assert.equal(MarkdownWriter.block(rendered(markdown), markdown), markdown);
    assert.equal(MarkdownWriter.block(rendered(markdown)), "- one\n- two");
  });

  test("writes elements a contenteditable inserts", () => {
    const paragraph = document.createElement("p");
    paragraph.innerHTML = "<b>bold</b> <i>it</i><br><div>next</div><span>plain</span> end";

    assert.equal(MarkdownWriter.block(paragraph), "**bold** *it*\\\n\\\nnextplain end");
  });

  test("moves the spaces around a mark outside of it", () => {
    const paragraph = document.createElement("p");
    paragraph.innerHTML = "a<b> bold </b>b";

    assert.equal(MarkdownWriter.block(paragraph), "a **bold** b");
  });

  test("drops a heading's line breaks", () => {
    const heading = document.createElement("h2");
    heading.innerHTML = "one<br>two";

    assert.equal(MarkdownWriter.block(heading), "## one two");
  });
});

describe("MarkdownWriter.text", () => {
  test("escapes what would read as Markdown", () => {
    assert.equal(MarkdownWriter.text("2 * 3 = `6` <b>"), "2 \\* 3 = \\`6\\` \\<b>");
    assert.equal(MarkdownWriter.text("# not a heading"), "\\# not a heading");
    assert.equal(MarkdownWriter.text("- not a list\n> nor a quote"), "\\- not a list\n\\> nor a quote");
    assert.equal(MarkdownWriter.text("1. not numbered"), "1\\. not numbered");
    assert.equal(MarkdownWriter.text("_emphasis_ but snake_case"), "\\_emphasis\\_ but snake_case");
    assert.equal(MarkdownWriter.text("~~strike~~"), "\\~\\~strike\\~\\~");
  });

  test("leaves plain text alone", () => {
    assert.equal(MarkdownWriter.text("Version 1.2 - 3 #tags > 2"), "Version 1.2 - 3 #tags > 2");
  });
});

describe("MarkdownWriter.retyped", () => {
  test("turns a paragraph into each block type", () => {
    const paragraph = rendered("First **line**\\\nsecond");

    assert.equal(MarkdownWriter.retyped(paragraph, "paragraph"), "First **line**\\\nsecond");
    assert.equal(MarkdownWriter.retyped(paragraph, "heading-2"), "## First **line** second");
    assert.equal(MarkdownWriter.retyped(paragraph, "quote"), "> First **line**\\\n> second");
    assert.equal(MarkdownWriter.retyped(paragraph, "bullet-list"), "- First **line**\n- second");
    assert.equal(MarkdownWriter.retyped(paragraph, "ordered-list"), "1. First **line**\n2. second");
  });

  test("turns list items into lines", () => {
    const list = rendered("- one\n- two\n  - nested");

    assert.equal(MarkdownWriter.retyped(list, "ordered-list"), "1. one\n2. two");
    assert.equal(MarkdownWriter.retyped(list, "paragraph"), "one\\\ntwo");
  });

  test("gives an empty block its marker", () => {
    const paragraph = document.createElement("p");

    assert.equal(MarkdownWriter.retyped(paragraph, "heading-1"), "# ");
    assert.equal(MarkdownWriter.retyped(paragraph, "paragraph"), "");
  });
});
