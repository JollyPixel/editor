// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { MarkdownWriter } from "#src/panes/markdown/blocks/MarkdownWriter.ts";

function rendered(
  markdown: string
): Element {
  const container = document.createElement("div");
  container.innerHTML = marked.parse(markdown, { async: false });
  const element = container.firstElementChild;
  assert.ok(element !== null, `"${markdown}" renders no element`);

  return element;
}

function element(
  tag: string,
  html: string
): HTMLElement {
  const created = document.createElement(tag);
  created.innerHTML = html;

  return created;
}

describe("MarkdownWriter.canWrite", () => {
  test("refuses a list or quote holding a block it would flatten", () => {
    const cases = [
      ["- one\n\n  ```ts\n  const a = 1;\n  ```\n- two", false],
      ["- one\n  - nested\n\n    ```\n    code\n    ```", false],
      ["- | a |\n  | - |\n  | b |", false],
      ["- > quoted", false],
      ["- # Title", false],
      ["> ```ts\n> const a = 1;\n> ```", false],
      ["> one\n>\n> ---", false],
      ["Hello `code`.", true],
      ["- one\n  - `nested`\n- two", true],
      ["> # Title\n>\n> Quoted\n>\n> - item", true]
    ] as const;
    for (const [markdown, writable] of cases) {
      assert.equal(MarkdownWriter.canWrite(rendered(markdown)), writable, markdown);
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
      "[bracket](<a(b.md>) and ![](a.png \"say \\\"hi\\\"\")",
      "Escaped \\* star, \\[brackets\\] and snake_case.",
      "~~gone~~ and ![logo](images/logo.png)",
      "Code with a ``tick ` inside``.",
      "# Title",
      "### Small *title*",
      "- one\n- two\n  - nested\n- three",
      "1. first\n2. second",
      "3. third\n4. fourth",
      "- loose\n\n- items\n\n  of two",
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
    const cases = [
      [
        "p",
        "<b>bold</b> <i>it</i><br><div>next</div><span>plain</span> end",
        "**bold** *it*\\\n\\\nnextplain end"
      ],
      ["p", "a<b> bold </b>b", "a **bold** b"],
      ["p", "<strong>one</strong><b> two</b> press <kbd>F5</kbd><br>", "**one two** press <kbd>F5</kbd>"],
      ["p", "a<b></b><code></code><!-- c --><a>b</a>&nbsp;c", "ab c"],
      ["h2", "one<br>two", "## one two"],
      ["blockquote", "loose<p>line</p><p></p>", "> loose\n>\n> line"]
    ];
    for (const [tag, html, markdown] of cases) {
      assert.equal(MarkdownWriter.block(element(tag, html)), markdown, html);
    }
  });
});

describe("MarkdownWriter.text", () => {
  test("typed text reads back as it was typed", () => {
    for (const typed of ["C #", "## #", "C#", "AT&amp;T", "&lt;b&gt; &#35; &#x23;", "Q&A; R&D", "a & b"]) {
      for (const tag of ["h1", "p"]) {
        const block = document.createElement(tag);
        block.textContent = typed;

        assert.equal(rendered(MarkdownWriter.block(block)).textContent?.trim(), typed, tag);
      }
    }
  });

  test("escapes only what would read as Markdown", () => {
    const cases = [
      ["2 * 3 = `6` <b>", "2 \\* 3 = \\`6\\` \\<b>"],
      ["# not a heading", "\\# not a heading"],
      ["- not a list\n> nor a quote", "\\- not a list\n\\> nor a quote"],
      ["1. not numbered", "1\\. not numbered"],
      ["_emphasis_ but snake_case", "\\_emphasis\\_ but snake_case"],
      ["---", "\\---"],
      ["~~strike~~", "\\~\\~strike\\~\\~"],
      ["Version 1.2 - 3 #tags > 2", "Version 1.2 - 3 #tags > 2"]
    ];
    for (const [text, markdown] of cases) {
      assert.equal(MarkdownWriter.text(text), markdown);
    }
  });
});
