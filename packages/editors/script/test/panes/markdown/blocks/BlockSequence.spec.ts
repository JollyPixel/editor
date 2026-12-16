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

describe("BlockSequence.rewrite", () => {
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
    assert.equal(
      rewrite(sequence, [one, two, text("New"), three]).markdown,
      "One\n\n\n<!-- kept -->\n\nTwo\n\nNew\n\nThree\n"
    );
    assert.equal(
      rewrite(sequence, [one, two, three, text("New")]).markdown,
      "One\n\n\n<!-- kept -->\n\nTwo\n\nThree\n\nNew\n"
    );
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
    assert.equal(
      rewrite(new BlockSequence([one, space("\n\n"), two]), [two, one]).markdown,
      "Two\n\nOne"
    );
  });
});

describe("BlockSequence.surviving", () => {
  test("places the blocks an edit leaves alone where they end up", () => {
    const one = text("One");
    const two = text("Two");
    const three = text("Three");
    const sequence = new BlockSequence([one, space("\n\n"), two, space("\n\n"), three]);

    assert.deepEqual(
      sequence.surviving(MarkdownEdit.between(sequence.markdown, "One\n\nTwo more\n\nThree"))
        .map(({ at, block }) => [at, block.raw]),
      [[0, "One"], [5, "Two"], [15, "Three"]]
    );
    assert.deepEqual(
      sequence.surviving(MarkdownEdit.between(sequence.markdown, "One\n\nTo\n\nThree"))
        .map(({ at, block }) => [at, block.raw]),
      [[0, "One"], [9, "Three"]]
    );
  });
});
