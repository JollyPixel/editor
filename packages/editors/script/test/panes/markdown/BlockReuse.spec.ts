// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import type { ShownBlock } from "#src/panes/markdown/Block.ts";
import { BlockReuse } from "#src/panes/markdown/BlockReuse.ts";
import type { PlacedBlock } from "#src/panes/markdown/BlockSequence.ts";
import { Island } from "#src/panes/markdown/editing/Island.ts";

function text(
  raw: string
): ShownBlock {
  return {
    kind: "text",
    raw,
    element: document.createElement("p")
  };
}

function plan(
  markdown: string,
  kept: readonly PlacedBlock[],
  candidates: readonly ShownBlock[] = []
): ReturnType<BlockReuse["plan"]> {
  const planned = new BlockReuse({
    kept,
    candidates
  }).plan(markdown, marked.lexer(markdown));
  assert.equal(planned.map(({ raw }) => raw).join(""), markdown);

  return planned;
}

describe("BlockReuse.plan", () => {
  test("keeps a block in place, and renders the others", () => {
    const one = text("One");
    const [first, , second] = plan("One\n\nTwo\n", [{ at: 0, block: one }]);

    assert.equal(first, one);
    assert.ok("token" in second);
    assert.equal(second.token.type, "paragraph");
  });

  test("finds a block that moved, unless its text now reads as another type", () => {
    const moved = text("Moved");
    const marker = text("- item");
    const planned = plan("Intro\n\nMoved\n\n- item", [], [moved, marker]);

    assert.equal(planned[2], moved);
    assert.ok("token" in planned[4]);
    assert.equal(planned[4].token.type, "list");
  });

  test("keeps a draft and an open source where they are", () => {
    const draft: ShownBlock = {
      kind: "draft",
      raw: "",
      element: document.createElement("p")
    };
    const table = Island.wrap([document.createElement("table")]);
    new Island(table).enableEditing("| a |\n| - |");
    new Island(table).openSource();
    const open: ShownBlock = {
      kind: "island",
      raw: "| a |\n| - |",
      element: table
    };
    const planned = plan("One\n\n| a |\n| - |\n\nTwo", [
      { at: 3, block: draft },
      { at: 5, block: open }
    ]);

    assert.equal(planned[1], draft);
    assert.equal(planned[3], open);
  });
});
