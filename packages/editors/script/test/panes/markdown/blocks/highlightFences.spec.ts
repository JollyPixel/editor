// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { highlightFences } from "#src/panes/markdown/blocks/highlightFences.ts";

function highlighted(
  html: string
): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = html;
  highlightFences(container);

  return container;
}

function rendered(
  markdown: string
): string {
  return marked.parse(markdown, { async: false });
}

describe("highlightFences", () => {
  test("colors a fence and keeps its exact text", () => {
    const text = "// <b>\n\nconst a = 'x';\n";
    const container = highlighted(rendered(`\`\`\`ts\n${text}\`\`\``));

    assert.equal(container.querySelector("code")?.textContent, text);
    assert.equal(container.querySelector(".token-comment")?.textContent, "// <b>");
    assert.equal(container.querySelector(".token-keyword")?.textContent, "const");
  });

  test("colors a fence nested in a list", () => {
    const container = highlighted(rendered("- one\n\n  ```wgsl\n  let a = 1;\n  ```"));

    assert.equal(container.querySelector("li .token-keyword")?.textContent, "let");
  });

  test("leaves other code as it was rendered", () => {
    for (const html of [
      rendered("```mermaid\nconst a;\n```"),
      rendered("```\nconst a;\n```"),
      rendered("Inline `const a`."),
      "<pre><code class=\"language-ts\">const <b>a</b>;</code></pre>"
    ]) {
      const untouched = document.createElement("div");
      untouched.innerHTML = html;

      assert.equal(highlighted(html).innerHTML, untouched.innerHTML);
    }
  });
});
