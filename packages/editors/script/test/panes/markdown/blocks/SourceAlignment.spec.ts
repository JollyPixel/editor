// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Links } from "marked";

// Import Internal Dependencies
import { SourceAlignment } from "#src/panes/markdown/blocks/SourceAlignment.ts";

function sourceFrom(
  raw: string,
  visible: string,
  offsets: readonly number[],
  links: Links = {}
): string[] {
  const alignment = SourceAlignment.between(raw, visible, links);

  return offsets.map((offset) => raw.slice(alignment.sourceAt(offset)));
}

describe("SourceAlignment", () => {
  test("skips the markup around the visible text", () => {
    assert.deepEqual(
      sourceFrom("# A **bold** word", "A bold word", [0, 2, 6, 11]),
      ["A **bold** word", "**bold** word", "** word", ""]
    );
  });

  test("finds back every visible offset from its source offset", () => {
    const raw = "See [the *link*](https://example.com) and `code`.";
    const visible = "See the link and code.";
    const alignment = SourceAlignment.between(raw, visible, {});

    for (let offset = 0; offset <= visible.length; offset++) {
      assert.equal(alignment.visibleAt(alignment.sourceAt(offset)), offset);
    }
  });

  test("a source offset inside markup lands on the nearest visible character before it", () => {
    const raw = "[link](https://example.com) after";
    const alignment = SourceAlignment.between(raw, "link after", {});

    assert.equal(alignment.sourceAt(4), raw.indexOf("]"));
    assert.deepEqual(
      [raw.indexOf("example"), 0, raw.length + 10].map((offset) => alignment.visibleAt(offset)),
      [4, 0, 10]
    );
  });

  test("text is never found inside a link address, a reference label or an attribute", () => {
    const links = {
      d: {
        href: "https://example.com",
        title: null
      }
    };

    assert.deepEqual(sourceFrom("[x](a.com)a", "xa", [2]), [""]);
    assert.deepEqual(sourceFrom("See [docs][d] daily", "See docs daily", [9], links), ["daily"]);
    assert.deepEqual(
      sourceFrom("<span title=\"hello\">hi</span> hello", "hi hello", [0]),
      ["hi</span> hello"]
    );
  });

  test("a character written as an entity or an escape covers its whole source", () => {
    assert.deepEqual(
      sourceFrom("a &lt; b and c < d", "a < b and c < d", [3, 4, 15]),
      [" b and c < d", "b and c < d", ""]
    );
    assert.deepEqual(sourceFrom("1\\. first", "1. first", [2]), [" first"]);
  });

  test("skips the markers and line breaks between lines", () => {
    assert.deepEqual(
      sourceFrom("- a\nb\n- c", "\na\nb\nc", [0, 1, 3, 5, 6]),
      ["a\nb\n- c", "a\nb\n- c", "b\n- c", "c", ""],
      "list"
    );
    assert.deepEqual(sourceFrom("> a\n> b", "\na\nb", [3]), ["b"], "quote");
    assert.deepEqual(sourceFrom("    a\n    b", "a\nb", [2]), ["b"], "indented code");
    assert.deepEqual(sourceFrom("```js\nsum\n```", "sum\n", [0, 3]), ["sum\n```", "\n```"], "fence");
  });

  test("visible text the source does not have maps to the next text they share", () => {
    assert.deepEqual(sourceFrom("Some *text*.", "Some 123 text.", [7, 14]), ["text*.", ""]);
  });

  test("an empty block maps to its start", () => {
    const alignment = SourceAlignment.between("", "", {});

    assert.deepEqual([alignment.sourceAt(0), alignment.visibleAt(0)], [0, 0]);
  });
});
