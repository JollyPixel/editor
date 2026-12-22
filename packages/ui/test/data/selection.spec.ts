// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  resolveSelection,
  TreeSnapshot,
  type ResolvedSelection
} from "../../src/data/tree/model.ts";

// CONSTANTS
const kRows = new TreeSnapshot([
  {
    id: "a",
    label: "A",
    children: ["a1", "a2", "a3", "a4"].map((id) => {
      return {
        id,
        label: id
      };
    })
  },
  { id: "b", label: "B" }
], new Set(["a"])).visibleRows;

function click(
  modifier: "shift" | "ctrl",
  clickedId: string,
  current: string[],
  anchorId = current[0],
  requireSelection = false
): ResolvedSelection {
  return resolveSelection({
    rows: kRows,
    clickedId,
    current,
    anchorId,
    shiftKey: modifier === "shift",
    ctrlKey: modifier === "ctrl",
    multiple: true,
    requireSelection
  });
}

describe("Data.resolveSelection", () => {
  test("ctrl adds to the selection", () => {
    assert.deepEqual(click("ctrl", "a2", ["a1"]), {
      selected: ["a1", "a2"],
      anchorId: "a1"
    });
  });

  test("shift selects the sibling range from the anchor, in either direction", () => {
    const selected = ["a1", "a2", "a3"];

    assert.deepEqual(click("shift", "a3", ["a1"]), { selected, anchorId: "a1" });
    assert.deepEqual(click("shift", "a1", ["a3"]), { selected, anchorId: "a3" });
  });

  test("a second shift click re-anchors from the same row, not the previous range", () => {
    assert.deepEqual(click("shift", "a2", ["a1", "a2", "a3"], "a1"), {
      selected: ["a1", "a2"],
      anchorId: "a1"
    });
  });

  test("shift and ctrl are a no-op across two different sibling groups", () => {
    for (const modifier of ["shift", "ctrl"] as const) {
      assert.deepEqual(click(modifier, "b", ["a1"]), {
        selected: ["a1"],
        anchorId: "a1"
      });
    }
  });

  test("ctrl removes a row, keeping the last one only when selection is required", () => {
    assert.deepEqual(click("ctrl", "a1", ["a1"]).selected, []);
    assert.deepEqual(click("ctrl", "a1", ["a1"], "a1", true).selected, ["a1"]);
    assert.deepEqual(click("ctrl", "a1", ["a1", "a2"], "a1", true), {
      selected: ["a2"],
      anchorId: "a2"
    });
  });
});
