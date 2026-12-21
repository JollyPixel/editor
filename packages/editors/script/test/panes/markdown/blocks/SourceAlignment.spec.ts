// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SourceAlignment } from "#src/panes/markdown/blocks/SourceAlignment.ts";

describe("SourceAlignment", () => {
  test("skips the markup around the visible text", () => {
    const raw = "# A **bold** word";
    const alignment = SourceAlignment.between(raw, "A bold word", {});

    assert.equal(alignment.sourceAt(0), raw.indexOf("A"));
    assert.equal(alignment.sourceAt(2), raw.indexOf(" **") + 1);
    assert.equal(alignment.sourceAt(6), raw.indexOf("d**") + 1);
    assert.equal(alignment.sourceAt(11), raw.length);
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

    assert.equal(alignment.visibleAt(raw.indexOf("example")), 4);
    assert.equal(alignment.sourceAt(4), raw.indexOf("]"));
    assert.equal(alignment.visibleAt(0), 0);
    assert.equal(alignment.visibleAt(raw.length + 10), 10);
  });

  test("text is never found inside the address of a link, the label of a reference or an attribute", () => {
    const address = "[x](a.com)a";
    assert.equal(SourceAlignment.between(address, "xa", {}).sourceAt(2), address.length);

    const reference = "See [docs][d] daily";
    const links = {
      d: {
        href: "https://example.com",
        title: null
      }
    };
    assert.equal(
      SourceAlignment.between(reference, "See docs daily", links).sourceAt(9),
      reference.indexOf(" daily") + 1
    );

    const attribute = "<span title=\"hello\">hi</span> hello";
    assert.equal(SourceAlignment.between(attribute, "hi hello", {}).sourceAt(0), attribute.indexOf("hi"));
  });

  test("a character written as an entity or an escape covers its whole source", () => {
    const entity = "a &lt; b and c < d";
    const alignment = SourceAlignment.between(entity, "a < b and c < d", {});

    assert.equal(alignment.sourceAt(3), entity.indexOf(" b"));
    assert.equal(alignment.sourceAt(4), entity.indexOf("b"));
    assert.equal(alignment.sourceAt(15), entity.length);

    const escape = "1\\. first";
    assert.equal(SourceAlignment.between(escape, "1. first", {}).sourceAt(2), escape.indexOf(" first"));
  });

  test("the line break before a list item is not a source line break", () => {
    const raw = "- a\nb\n- c";
    const alignment = SourceAlignment.between(raw, "\na\nb\nc", {});

    assert.equal(alignment.sourceAt(0), raw.indexOf("a"));
    assert.equal(alignment.sourceAt(1), raw.indexOf("a"));
    assert.equal(alignment.sourceAt(3), raw.indexOf("b"));
    assert.equal(alignment.sourceAt(5), raw.indexOf("c"));
    assert.equal(alignment.sourceAt(6), raw.length);
  });

  test("skips the markers of quoted and indented lines", () => {
    const quote = "> a\n> b";
    assert.equal(SourceAlignment.between(quote, "\na\nb", {}).sourceAt(3), quote.lastIndexOf("b"));

    const code = "    a\n    b";
    assert.equal(SourceAlignment.between(code, "a\nb", {}).sourceAt(2), code.indexOf("b"));
  });

  test("starts after the fence line of a code block", () => {
    const raw = "```js\nsum\n```";
    const alignment = SourceAlignment.between(raw, "sum\n", {});

    assert.equal(alignment.sourceAt(0), raw.indexOf("sum"));
    assert.equal(alignment.sourceAt(3), raw.indexOf("sum") + 3);
  });

  test("visible text the source does not have maps to the next text they share", () => {
    const raw = "Some *text*.";
    const alignment = SourceAlignment.between(raw, "Some 123 text.", {});

    assert.equal(alignment.sourceAt(7), raw.indexOf("text"));
    assert.equal(alignment.sourceAt(14), raw.length);
  });

  test("an empty block maps to its start", () => {
    const alignment = SourceAlignment.between("", "", {});

    assert.equal(alignment.sourceAt(0), 0);
    assert.equal(alignment.visibleAt(0), 0);
  });
});
