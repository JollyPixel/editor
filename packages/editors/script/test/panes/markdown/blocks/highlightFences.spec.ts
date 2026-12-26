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

describe("highlightFences", () => {
  test("colors a fence and keeps its exact text", () => {
    const text = "// <b>\n\nconst a = 'x';\n";
    const container = highlighted(marked(`\`\`\`ts\n${text}\`\`\``, { async: false }));

    assert.equal(container.querySelector("code")?.textContent, text);
    assert.equal(container.querySelector(".token-comment")?.textContent, "// <b>");
    assert.equal(container.querySelector(".token-keyword")?.textContent, "const");
  });

  test("colors a fence nested in a list", () => {
    const container = highlighted("<li><pre><code class=\"language-wgsl\">let a = 1;</code></pre></li>");

    assert.equal(container.querySelector("li .token-keyword")?.textContent, "let");
  });

  test("leaves other code as it was rendered", () => {
    for (const html of [
      "<pre><code class=\"language-mermaid\">const a;</code></pre>",
      "<pre><code>const a;</code></pre>",
      "<p>Inline <code class=\"language-ts\">const a</code>.</p>",
      "<pre><code class=\"language-ts\">const <b>a</b>;</code></pre>"
    ]) {
      assert.equal(highlighted(html).innerHTML, html);
    }
  });
});
