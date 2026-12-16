// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TouchedElements } from "#src/panes/markdown/blocks/TouchedElements.ts";

describe("TouchedElements", () => {
  test("knows at once which block changed, however deep, until it forgets", (context) => {
    const article = document.createElement("article");
    article.innerHTML = "<p>one</p><ul><li>two</li></ul>";
    const [line, list] = Array.from(article.children).filter((element) => element instanceof HTMLElement);
    const touched = new TouchedElements(article);
    context.after(() => touched.dispose());

    article.querySelector("li")?.append("!");
    article.append(document.createElement("p"));
    assert.deepEqual([touched.has(line), touched.has(list)], [false, true]);

    line.append("!");
    touched.forget();
    assert.deepEqual([touched.has(line), touched.has(list)], [false, false]);
  });
});
