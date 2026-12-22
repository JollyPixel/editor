// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  applyLayoutChange,
  cloneLayout,
  floatPane,
  movePane,
  panePlacement,
  reconcileLayout
} from "../../../src/containers/dock/layout.ts";
import {
  DECLARED_LAYOUT,
  panesByDock
} from "../../fixtures/dockLayout.ts";

// CONSTANTS
const kBase = reconcileLayout(null, DECLARED_LAYOUT);
const kGeometry = {
  x: 10,
  y: 20,
  width: 200,
  height: 100
};

describe("Containers.movePane", () => {
  test("reorders within a dock using an insertion index that counts the pane", () => {
    const moved = movePane(kBase, "inspector", "right", 2);

    assert.deepEqual(panesByDock(moved).right, ["layers", "inspector"]);
    assert.deepEqual(panesByDock(kBase).right, ["inspector", "layers"]);
  });

  test("moves a pane across docks, clamping the index and ignoring an unknown dock", () => {
    assert.deepEqual(panesByDock(movePane(kBase, "hierarchy", "right", 1)), {
      left: [],
      right: ["inspector", "hierarchy", "layers"]
    });
    assert.deepEqual(
      panesByDock(movePane(kBase, "hierarchy", "right", 99)).right,
      ["inspector", "layers", "hierarchy"]
    );
    assert.equal(movePane(kBase, "hierarchy", "missing", 0), kBase);
  });
});

test("Containers.floatPane detaches a pane, and docking it keeps its geometry remembered", () => {
  const floating = floatPane(kBase, "layers", kGeometry);
  const docked = movePane(floating, "layers", "left", 0);

  assert.deepEqual(panesByDock(floating).right, ["inspector"]);
  assert.deepEqual(floating.floating.layers, kGeometry);
  assert.deepEqual(floating.geometry.layers, kGeometry);
  assert.equal(panePlacement(floating, "layers"), null);
  assert.deepEqual(docked.floating, {});
  assert.deepEqual(docked.geometry.layers, kGeometry);
  assert.deepEqual(panesByDock(docked).left, ["layers", "hierarchy"]);
});

test("Containers.panePlacement reports the dock, index and pane count", () => {
  assert.deepEqual(panePlacement(kBase, "layers"), {
    dock: "right",
    column: "primary",
    index: 1,
    count: 2,
    group: ["layers"],
    active: true
  });
});

describe("Containers.applyLayoutChange", () => {
  test("updates dock size and collapse", () => {
    const { left } = applyLayoutChange(kBase, {
      type: "dock",
      dock: "left",
      size: 320,
      collapsed: true
    }).docks;

    assert.equal(left.size, 320);
    assert.equal(left.collapsed, true);
    assert.equal(kBase.docks.left.size, undefined);
  });

  test("merges geometry into a floating pane only", () => {
    const change = {
      type: "floating" as const,
      pane: "layers",
      geometry: {
        x: 50,
        width: undefined
      }
    };
    const next = applyLayoutChange(floatPane(kBase, "layers", kGeometry), change);

    assert.deepEqual(next.floating.layers, {
      ...kGeometry,
      x: 50
    });
    assert.deepEqual(next.geometry.layers, next.floating.layers);
    assert.equal(applyLayoutChange(kBase, change), kBase);
  });

  test("records pane collapse and folder state", () => {
    const collapsed = applyLayoutChange(kBase, {
      type: "pane",
      pane: "inspector",
      collapsed: true
    });
    const folded = applyLayoutChange(collapsed, {
      type: "folder",
      pane: "inspector",
      folder: "transform",
      open: false
    });

    assert.deepEqual(folded.panes.inspector, { collapsed: true });
    assert.deepEqual(folded.folders.inspector, { transform: { open: false } });
  });
});

test("Containers.cloneLayout returns a copy that shares no nested state", () => {
  const base = floatPane(kBase, "layers", { x: 1 });
  const copy = cloneLayout(base);
  assert.deepEqual(copy, base);

  copy.docks.left.groups[0].panes.push("extra");
  copy.floating.layers.x = 99;

  assert.deepEqual(panesByDock(base).left, ["hierarchy"]);
  assert.equal(base.floating.layers.x, 1);
});
