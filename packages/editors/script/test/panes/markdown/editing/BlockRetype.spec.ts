// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { BlockRetype } from "#src/panes/markdown/editing/BlockRetype.ts";
import { Island } from "#src/panes/markdown/blocks/Island.ts";
import type { MarkdownBlockType } from "#src/panes/markdown/editing/MarkdownFormat.ts";
import { readBlock } from "#src/panes/markdown/blocks/readBlock.ts";

function rendered(
  markdown: string
): HTMLElement {
  const article = document.createElement("article");
  article.innerHTML = marked.parse(markdown, { async: false });

  return article;
}

function retype(
  article: HTMLElement,
  type: MarkdownBlockType,
  covered = ""
): string {
  const blocks = Array.from(article.children).filter((element) => element instanceof HTMLElement);
  const items = blocks
    .flatMap((block) => Array.from(block.children))
    .filter((item) => item.textContent?.includes(covered));
  new BlockRetype(type, items).apply(blocks);

  return Array.from(
    article.children,
    (element) => {
      assert.ok(element instanceof HTMLElement);

      return Island.holds(element) ? "island" : readBlock(element).markdown();
    }
  ).join("\n\n");
}

function retyped(
  markdown: string,
  type: MarkdownBlockType,
  covered = ""
): string {
  return retype(rendered(markdown), type, covered);
}

describe("BlockRetype", () => {
  test("turns a paragraph into each block type", () => {
    const paragraph = "First **line**\\\nsecond";

    assert.equal(retyped(paragraph, "paragraph"), paragraph);
    assert.equal(retyped(paragraph, "heading-2"), "## First **line** second");
    assert.equal(retyped(paragraph, "quote"), "> First **line**\\\n> second");
    assert.equal(retyped(paragraph, "bullet-list"), "- First **line**\n- second");
    assert.equal(retyped(paragraph, "ordered-list"), "1. First **line**\n2. second");
  });

  test("gathers several blocks into one list or quote", () => {
    assert.equal(retyped("# One\n\nTwo", "bullet-list"), "- One\n- Two");
    assert.equal(retyped("One\n\n- two\n- three", "ordered-list"), "1. One\n2. two\n3. three");
    assert.equal(retyped("One\n\nTwo", "quote"), "> One\n>\n> Two");
    assert.equal(retyped("One\n\nTwo", "heading-1"), "# One\n\n# Two");
  });

  test("keeps nested items when a list changes marker, and when it stops being one", () => {
    const list = "- one\n- two\n  - nested";

    assert.equal(retyped(list, "ordered-list"), "1. one\n2. two\n   - nested");
    assert.equal(retyped(list, "paragraph"), "one\n\ntwo\n\nnested");
  });

  test("takes only the covered items out of a list", () => {
    assert.equal(retyped("- one\n- two\n- three", "paragraph", "two"), "- one\n\ntwo\n\n- three");
    assert.equal(retyped("1. one\n2. two", "heading-2", "one"), "## one\n\n2. two");
  });

  test("leaves code and islands in place, as the same elements", () => {
    const article = rendered("One\n\n```\ncode\n```\n\nTwo\n\n| a |\n| - |\n\nThree");
    const table = article.querySelector("table");
    assert.ok(table !== null);
    const island = Island.wrap([table.cloneNode(true)]);
    table.replaceWith(island);
    const code = article.querySelector("pre");

    assert.equal(
      retype(article, "bullet-list"),
      "- One\n\n```\ncode\n```\n\n- Two\n\nisland\n\n- Three"
    );
    assert.equal(article.children[1], code);
    assert.equal(article.children[3], island);
  });

  test("gives an empty block its marker", () => {
    const types = ["heading-1", "bullet-list", "ordered-list", "quote", "paragraph"] as const;
    const written = types.map((type) => {
      const article = document.createElement("article");
      article.append(document.createElement("p"));

      return retype(article, type);
    });

    assert.deepEqual(written, ["#", "-", "1.", ">", ""]);
  });
});
