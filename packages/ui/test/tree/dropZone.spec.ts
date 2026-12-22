// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  resolveDropIndicatorRow,
  resolveRowDropStyle,
  TreeSnapshot
} from "../../src/tree/model.ts";
import { TreeDrop } from "../../src/tree/TreeDrop.ts";
import { TREE } from "../fixtures/tree.ts";

describe("Data.TreeDrop.zone", () => {
  test("splits a row into its top quarter, middle half and bottom quarter", () => {
    const zones = [0, 4, 5, 10, 15, 16, 19].map((offset) => TreeDrop.zone({ top: 0, height: 20 }, offset));

    assert.deepEqual(zones, ["above", "above", "inside", "inside", "inside", "below", "below"]);
  });

  test("offsets the client position by the top of the row", () => {
    const row = { top: 100, height: 40 };

    assert.deepEqual(
      [105, 120, 135].map((clientY) => TreeDrop.zone(row, clientY)),
      ["above", "inside", "below"]
    );
  });
});

describe("Data.resolveDropIndicatorRow", () => {
  const snapshot = new TreeSnapshot(TREE, new Set(["a", "a2"]));

  test("anchors at the hovered row with the target's indent, promoted or not", () => {
    const cases = [
      ["a", "a", "below", 0],
      ["a", "a", "inside", 0],
      ["a2", "a2", "above", 1],
      ["a", "a2a", "below", 0]
    ] as const;
    for (const [targetId, anchorId, where, indent] of cases) {
      assert.deepEqual(
        resolveDropIndicatorRow(snapshot, { targetId, anchorId, where }),
        { rowId: anchorId, where, indent }
      );
    }
  });

  test("returns null when the target id is unknown", () => {
    assert.equal(
      resolveDropIndicatorRow(snapshot, { targetId: "missing", anchorId: "missing", where: "below" }),
      null
    );
  });
});

test("Data.resolveRowDropStyle draws the line on the anchor row only, at the target's indent", () => {
  const indicator = {
    rowId: "a2a",
    where: "below",
    indent: 0
  } as const;

  assert.deepEqual(resolveRowDropStyle("a2a", "2em", indicator), {
    drop: "below",
    dropIndent: "calc(0 * var(--jolly-tree-indent, 16px))"
  });
  for (const other of [indicator, null]) {
    assert.deepEqual(resolveRowDropStyle("a1", "1em", other), {
      drop: null,
      dropIndent: "1em"
    });
  }
});
