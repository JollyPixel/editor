// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ArticleSource } from "#src/panes/markdown/ArticleSource.ts";
import type { PlacedBlock } from "#src/panes/markdown/blocks/BlockSequence.ts";
import { readBlock } from "#src/panes/markdown/blocks/readBlock.ts";

// CONSTANTS
const kBlocks = [
  ["# Title", "<h1>Title</h1>"],
  ["First *paragraph* here.", "<p>First <em>paragraph</em> here.</p>"],
  ["```ts\nconst x = 1;\n```", "<pre><code>const x = 1;\n</code></pre>"],
  ["- one\n- two", "<ul><li>one</li><li>two</li></ul>"],
  ["| a |\n| - |\n| b |", "<div class=\"island\"><table><tbody><tr><td>b</td></tr></tbody></table></div>"],
  ["Last.", "<p>Last.</p>"],
  ["", "<p><br></p>"]
] as const;
const kSeparator = "\n\n";
const kMarkdown = kBlocks.map(([raw]) => raw).filter((raw) => raw !== "").join(kSeparator);

function render() {
  const article = document.createElement("article");
  article.innerHTML = kBlocks.map(([, html]) => html).join("");
  const placed: PlacedBlock[] = [];
  let at = 0;
  for (const [index, [raw]] of kBlocks.entries()) {
    const element = article.children[index];
    assert.ok(element instanceof HTMLElement);
    placed.push({
      at,
      block: {
        raw,
        content: readBlock(element)
      }
    });
    at += raw.length + (kBlocks[index + 1]?.[0] === "" ? 0 : kSeparator.length);
  }

  return {
    article,
    source: new ArticleSource(article, placed, {})
  };
}

function firstText(
  article: HTMLElement,
  selector: string
): Text {
  const node = article.querySelector(selector)?.firstChild;
  assert.ok(node instanceof Text);

  return node;
}

describe("ArticleSource", () => {
  test("maps a point of the article to its source offset, and back", () => {
    const { article, source } = render();

    for (const [selector, offset, expected] of [
      ["h1", 0, kMarkdown.indexOf("Title")],
      ["p em", 4, kMarkdown.indexOf("paragraph") + 4],
      ["pre code", 6, kMarkdown.indexOf("const x") + 6],
      ["li:last-child", 2, kMarkdown.indexOf("two") + 2]
    ] as const) {
      const point = { node: firstText(article, selector), offset };
      assert.equal(source.offsetAt(point), expected, selector);
      assert.deepEqual(source.pointAt(expected), point, selector);
    }
  });

  test("a point in a block the article cannot write maps to the whole block", () => {
    const { article, source } = render();

    assert.equal(
      source.offsetAt({ node: firstText(article, ".island td"), offset: 1 }),
      kMarkdown.indexOf("| a |")
    );
    assert.deepEqual(source.pointAt(kMarkdown.indexOf("| b |")), { node: article, offset: 4 });
  });

  test("the end of the last paragraph stays in that paragraph, not in the empty line after it", () => {
    const { article, source } = render();

    assert.deepEqual(source.pointAt(kMarkdown.length), {
      node: firstText(article, "p:nth-last-child(2)"),
      offset: 5
    });
  });

  test("a point between two blocks is the start of the next, and one outside is nowhere", () => {
    const { article, source } = render();

    assert.equal(source.offsetAt({ node: article, offset: 1 }), kMarkdown.indexOf("First"));
    assert.equal(source.offsetAt({ node: article, offset: kBlocks.length }), kMarkdown.length);
    assert.equal(source.offsetAt({ node: document.createElement("p"), offset: 0 }), null);
  });

  test("an article without blocks has no point", () => {
    assert.equal(new ArticleSource(document.createElement("article"), [], {}).pointAt(0), null);
  });
});
