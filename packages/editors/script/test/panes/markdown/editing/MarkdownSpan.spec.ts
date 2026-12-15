// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { MarkdownEdit } from "#src/panes/markdown/editing/MarkdownEdit.ts";
import { MarkdownSpan } from "#src/panes/markdown/editing/MarkdownSpan.ts";

describe("MarkdownEdit", () => {
  test("finds the smallest replacement between two texts", () => {
    const edit = MarkdownEdit.between("Hello world", "Hello brave world");

    assert.deepEqual(
      [edit.at, edit.deleted, edit.inserted],
      [6, "", "brave "]
    );
    assert.equal(edit.applyTo("Hello world"), "Hello brave world");
    assert.ok(MarkdownEdit.between("same", "same").empty);
  });

  test("applies only to the text it was made from", () => {
    const edit = new MarkdownEdit(2, "cd", "X");

    assert.equal(edit.shiftedBy(1).applyTo("_abcdef"), "_abXef");
    assert.throws(() => edit.applyTo("abzzef"), RangeError);
    assert.throws(() => new MarkdownEdit(-1, "", "x"), RangeError);
  });

  test("maps a position through the replacement", () => {
    const edit = new MarkdownEdit(2, "cd", "XYZ");

    assert.equal(edit.mapPosition(1), 1);
    assert.equal(edit.mapPosition(2), 2);
    assert.equal(edit.mapPosition(3), 5);
    assert.equal(edit.mapPosition(6), 7);
  });
});

describe("MarkdownSpan", () => {
  test("shifts past an edit made before it", () => {
    const span = new MarkdownSpan(10, 20);

    assert.deepEqual(span.across(new MarkdownEdit(2, "ab", "")), new MarkdownSpan(8, 18));
    assert.deepEqual(span.across(new MarkdownEdit(10, "", "xyz")), new MarkdownSpan(13, 23));
    assert.deepEqual(span.across(new MarkdownEdit(8, "ab", "")), new MarkdownSpan(8, 18));
  });

  test("stays put for an edit made after it", () => {
    const span = new MarkdownSpan(10, 20);

    assert.equal(span.across(new MarkdownEdit(20, "", "x")), span);
    assert.equal(span.across(new MarkdownEdit(25, "abc", "")), span);
  });

  test("gives up when an edit touches its text", () => {
    const span = new MarkdownSpan(10, 20);

    assert.equal(span.across(new MarkdownEdit(15, "", "x")), null);
    assert.equal(span.across(new MarkdownEdit(8, "abcd", "")), null);
    assert.equal(span.across(new MarkdownEdit(19, "ab", "")), null);
  });

  test("keeps an empty span in front of a deletion that starts at it", () => {
    const span = new MarkdownSpan(10);

    assert.equal(span.across(new MarkdownEdit(10, "abc", "")), span);
    assert.deepEqual(span.across(new MarkdownEdit(10, "", "ab")), new MarkdownSpan(12));
    assert.equal(span.across(new MarkdownEdit(9, "ab", "")), null);
  });

  test("finds its unchanged text again after edits on both sides", () => {
    const before = "a\n\nkeep\n\nz";
    const after = "intro\n\na\n\nkeep\n\nend";
    const span = new MarkdownSpan(3, 7);

    assert.deepEqual(span.foundIn(before, after, 0), new MarkdownSpan(10, 14));
    assert.equal(span.foundIn(before, "a\n\nchanged\n\nz", 3), null);
    assert.equal(new MarkdownSpan(3).foundIn(before, after, 3), null);
  });

  test("picks the copy of its text nearest to where it was", () => {
    const span = new MarkdownSpan(5, 8);

    assert.deepEqual(span.foundIn("- a\n\n- a\n\n- a", "x- a\n\n- a\n\n- a", 6), new MarkdownSpan(6, 9));
  });

  test("tells which ranges it intersects", () => {
    const span = new MarkdownSpan(10, 20);
    const draft = new MarkdownSpan(10);

    assert.ok(span.intersects(5, 11));
    assert.ok(!span.intersects(20, 30));
    assert.ok(!draft.intersects(5, 10));
    assert.ok(!draft.intersects(10, 15));
    assert.ok(draft.intersects(5, 15));
    assert.throws(() => new MarkdownSpan(5, 4), RangeError);
  });
});

describe("marked tokens", () => {
  test("cover the whole source, so block offsets add up", () => {
    const markdown = [
      "# Title",
      "",
      "Intro with [a reference][ref].",
      "",
      "- one",
      "- two",
      "",
      "[ref]: https://jollypixel.dev",
      "",
      "```ts",
      "const x = 1;",
      "```",
      "| a | b |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "<p align=\"center\">html</p>",
      "",
      "end"
    ].join("\n");

    assert.equal(marked.lexer(markdown).map((token) => token.raw).join(""), markdown);
  });
});
