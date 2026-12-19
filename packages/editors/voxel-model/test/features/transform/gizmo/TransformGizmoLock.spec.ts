// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createGizmoFixture } from "../../../fixtures/gizmo.ts";

describe("TransformGizmo locks", () => {
  test("shows no handle and no pivot marker on a block its target locks", () => {
    const { addBlock, selection, tool, gizmo } = createGizmoFixture();
    const block = addBlock();
    const locked = new Set<string>();
    tool.use({
      ...tool.target,
      locks: ({ uuid }) => locked.has(uuid)
    });
    tool.mode = "pivot";
    selection.select(block.uuid);
    assert.deepEqual(
      [gizmo.activeControls.enabled, block.pivotMarkerVisible],
      [true, true]
    );

    locked.add(block.uuid);
    tool.emit("change");

    assert.deepEqual(
      [gizmo.activeControls.enabled, block.pivotMarkerVisible],
      [false, false]
    );

    locked.clear();
    tool.emit("change");
    assert.equal(gizmo.activeControls.enabled, true);
  });
});
