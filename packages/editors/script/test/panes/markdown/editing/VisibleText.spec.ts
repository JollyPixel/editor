// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VisibleText } from "#src/panes/markdown/editing/VisibleText.ts";

function article(
  html: string
): HTMLElement {
  const element = document.createElement("article");
  element.innerHTML = html;

  return element;
}

describe("VisibleText", () => {
  test("reads the same text from a list and from paragraphs", () => {
    const list = new VisibleText(article("<ul>\n<li>one</li>\n<li><p>two</p></li>\n</ul>"));
    const paragraphs = new VisibleText(article("<p>one</p><p>two</p>"));

    assert.equal(list.text, "\none\ntwo");
    assert.equal(paragraphs.text, list.text);
  });

  test("finds back the point it located, on each side of a line", () => {
    const root = article("<p>a<b>bc</b></p><p>d</p>");
    const [bold, next] = ["b", "p:last-child"].map((selector) => root.querySelector(selector)?.firstChild);
    assert.ok(bold && next);
    const visible = new VisibleText(root);

    for (const point of [
      { node: bold, offset: 2 },
      { node: next, offset: 0 }
    ]) {
      const offset = visible.locate(point);
      assert.ok(offset !== null);
      assert.deepEqual(visible.pointAt(offset), point);
    }
  });

  test("places the caret in an empty line, and after a line break", () => {
    const root = article("<p>a</p><p><br></p><p>b<br>c</p>");
    const [, empty, broken] = root.children;
    const visible = new VisibleText(root);

    assert.equal(visible.text, "\na\n\nb\nc");
    assert.deepEqual(visible.pointAt(3), { node: empty, offset: 0 });
    assert.equal(visible.locate({ node: broken, offset: 2 }), 6);
    assert.equal(visible.locate({ node: root, offset: 3 }), visible.text.length);
  });

  test("reads nothing of a field or an opaque element, nor of a node outside", () => {
    const visible = new VisibleText(article("<input><div contenteditable=\"false\">x</div>"));

    assert.equal(visible.text, "\n");
    assert.equal(visible.locate({ node: document.createElement("p"), offset: 0 }), null);
    assert.deepEqual(new VisibleText(article("")).pointAt(2).offset, 0);
  });
});
