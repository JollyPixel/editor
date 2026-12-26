// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  HiddenBlock,
  ShownBlock
} from "#src/panes/markdown/blocks/Block.ts";
import { BlockSequence } from "#src/panes/markdown/blocks/BlockSequence.ts";
import { MarkdownEdit } from "#src/panes/markdown/blocks/MarkdownEdit.ts";
import { readBlock } from "#src/panes/markdown/blocks/readBlock.ts";

// CONSTANTS
const kComment: HiddenBlock = {
  kind: "hidden",
  raw: "<!-- kept -->"
};

function space(
  raw: string
): HiddenBlock {
  return {
    kind: "space",
    raw
  };
}

function text(
  raw: string,
  element: HTMLElement = document.createElement("p")
): ShownBlock {
  return {
    raw,
    content: readBlock(element)
  };
}

function rewrite(
  sequence: BlockSequence,
  shown: readonly ShownBlock[]
): BlockSequence {
  const written = new Map(shown.map((block) => [block.content.element, block]));

  return sequence.rewrite(
    written.keys(),
    (element, known) => written.get(element) ?? known ?? text("", element)
  );
}

describe("BlockSequence", () => {
  const one = text("One");
  const two = text("Two");
  const three = text("Three");
  const sequence = new BlockSequence([
    one,
    space("\n\n\n"),
    kComment,
    space("\n\n"),
    two,
    space("\n\n"),
    three,
    space("\n")
  ]);

  test("keeps the exact text between the blocks it finds back", () => {
    const edited = text("Two!", two.content.element);

    assert.equal(rewrite(sequence, [one, two, three]).markdown, sequence.markdown);
    assert.equal(
      rewrite(sequence, [one, edited, three]).markdown,
      "One\n\n\n<!-- kept -->\n\nTwo!\n\nThree\n"
    );
  });

  test("separates a new block by a blank line, and keeps the end of the file", () => {
    const added = text("New");

    assert.equal(
      rewrite(sequence, [one, two, added, three]).markdown,
      "One\n\n\n<!-- kept -->\n\nTwo\n\nNew\n\nThree\n"
    );
    assert.equal(
      rewrite(sequence, [one, added, two, three]).markdown,
      "One\n\nNew\n\n<!-- kept -->\n\nTwo\n\nThree\n"
    );
    assert.equal(rewrite(sequence, [one, two, three, added]).markdown, `${sequence.markdown}\nNew\n`);
  });

  test("closes the gap a removed block leaves, without losing a comment", () => {
    assert.equal(rewrite(sequence, [one, two]).markdown, "One\n\n\n<!-- kept -->\n\nTwo\n");
    assert.equal(rewrite(sequence, [three]).markdown, "<!-- kept -->\n\nThree\n");
    assert.equal(rewrite(sequence, [one, three]).markdown, "One\n\n<!-- kept -->\n\nThree\n");
    assert.equal(rewrite(sequence, []).markdown, "<!-- kept -->\n");
  });

  test("writes nothing for a draft until it holds text", () => {
    const draft = text("");
    const drafted = rewrite(sequence, [one, two, draft, three]);

    assert.equal(drafted.markdown, sequence.markdown);
    assert.equal(
      rewrite(drafted, [one, two, text("Typed", draft.content.element), three]).markdown,
      "One\n\n\n<!-- kept -->\n\nTwo\n\nTyped\n\nThree\n"
    );
  });

  test("moves a block to its new place", () => {
    const pair = new BlockSequence([one, space("\n\n"), two]);

    assert.equal(rewrite(pair, [two, one]).markdown, "Two\n\nOne");
  });

  test("places the blocks an edit leaves alone where they end up", () => {
    const lines = new BlockSequence([one, space("\n\n"), two, space("\n\n"), three]);
    function surviving(
      markdown: string
    ): unknown[] {
      return lines.surviving(MarkdownEdit.between(lines.markdown, markdown))
        .map(({ at, block }) => [at, block.raw]);
    }

    assert.deepEqual(surviving("One\n\nTwo more\n\nThree"), [[0, "One"], [5, "Two"], [15, "Three"]]);
    assert.deepEqual(surviving("One\n\nTo\n\nThree"), [[0, "One"], [9, "Three"]]);
  });
});
