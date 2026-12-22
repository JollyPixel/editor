// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PaneLayout } from "../../../src/containers/dock/PaneLayout.ts";
import {
  DECLARED_LAYOUT,
  panesByDock
} from "../../fixtures/dockLayout.ts";

// CONSTANTS
const kBase = PaneLayout.EMPTY.reconcile(DECLARED_LAYOUT);
const kGeometry = {
  x: 10,
  y: 20,
  width: 200,
  height: 100
};

describe("Containers.PaneLayout.move", () => {
  test("reorders within a dock using an insertion index that counts the pane", () => {
    const moved = kBase.move("inspector", "right", 2);

    assert.deepEqual(panesByDock(moved.snapshot()).right, ["layers", "inspector"]);
    assert.deepEqual(panesByDock(kBase.snapshot()).right, ["inspector", "layers"]);
  });

  test("moves a pane across docks, clamping the index and ignoring an unknown dock", () => {
    assert.deepEqual(panesByDock(kBase.move("hierarchy", "right", 1).snapshot()), {
      left: [],
      right: ["inspector", "hierarchy", "layers"]
    });
    assert.deepEqual(
      panesByDock(kBase.move("hierarchy", "right", 99).snapshot()).right,
      ["inspector", "layers", "hierarchy"]
    );
    assert.equal(kBase.move("hierarchy", "missing", 0), kBase);
  });
});

test("Containers.PaneLayout.float detaches a pane, and docking it keeps its geometry remembered", () => {
  const floating = kBase.float("layers", kGeometry);
  const docked = floating.move("layers", "left", 0);

  assert.deepEqual(panesByDock(floating.snapshot()).right, ["inspector"]);
  assert.deepEqual(floating.snapshot().floating.layers, kGeometry);
  assert.deepEqual(floating.geometry("layers"), kGeometry);
  assert.equal(floating.placement("layers"), null);
  assert.deepEqual(docked.snapshot().floating, {});
  assert.deepEqual(docked.geometry("layers"), kGeometry);
  assert.deepEqual(panesByDock(docked.snapshot()).left, ["layers", "hierarchy"]);
});

test("Containers.PaneLayout.placement reports the dock, index and pane count", () => {
  assert.deepEqual(kBase.placement("layers"), {
    dock: "right",
    column: "primary",
    index: 1,
    count: 2,
    group: ["layers"],
    active: true
  });
});

describe("Containers.PaneLayout.apply", () => {
  test("ignores docks and floating panes named after inherited properties", () => {
    for (const key of ["__proto__", "constructor"]) {
      assert.equal(kBase.apply({
        type: "dock",
        dock: key,
        size: 320
      }), kBase);
      assert.equal(kBase.apply({
        type: "floating",
        pane: key,
        geometry: kGeometry
      }), kBase);
    }

    assert.equal("size" in {}, false);
    assert.equal("x" in {}, false);
  });

  test("updates dock size and collapse", () => {
    const { left } = kBase.apply({
      type: "dock",
      dock: "left",
      size: 320,
      collapsed: true
    }).snapshot().docks;

    assert.equal(left.size, 320);
    assert.equal(left.collapsed, true);
    assert.equal(kBase.snapshot().docks.left.size, undefined);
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
    const next = kBase.float("layers", kGeometry).apply(change);

    assert.deepEqual(next.snapshot().floating.layers, {
      ...kGeometry,
      x: 50
    });
    assert.deepEqual(next.geometry("layers"), next.snapshot().floating.layers);
    assert.equal(kBase.apply(change), kBase);
  });

  test("records pane collapse and folder state", () => {
    const collapsed = kBase.apply({
      type: "pane",
      pane: "inspector",
      collapsed: true
    });
    const folded = collapsed.apply({
      type: "folder",
      pane: "inspector",
      folder: "transform",
      open: false
    });

    assert.deepEqual(folded.snapshot().panes.inspector, { collapsed: true });
    assert.deepEqual(folded.folders("inspector"), { transform: { open: false } });
  });
});

test("Containers.PaneLayout returns itself when an edit changes nothing", () => {
  const layout = kBase
    .float("layers", kGeometry)
    .apply({
      type: "pane",
      pane: "inspector",
      collapsed: true
    });

  assert.equal(layout.move("inspector", "right", 0), layout);
  assert.equal(layout.move("inspector", "right", 1), layout);
  assert.equal(layout.float("layers", kGeometry), layout);
  assert.equal(layout.reconcile(DECLARED_LAYOUT), layout);
  assert.equal(layout.apply({
    type: "pane",
    pane: "inspector",
    collapsed: true
  }), layout);
  assert.equal(layout.apply({
    type: "dock",
    dock: "left",
    collapsed: false
  }), layout);
});

test("Containers.PaneLayout shares no nested state with the snapshots it takes and gives", () => {
  const source = kBase.float("layers", { x: 1 }).snapshot();
  const layout = PaneLayout.fromSnapshot(source);
  const copy = layout.snapshot();
  assert.deepEqual(copy, source);

  for (const snapshot of [source, copy]) {
    snapshot.docks.left.groups[0].panes.push("extra");
    snapshot.floating.layers.x = 99;
  }

  assert.deepEqual(panesByDock(layout.snapshot()).left, ["hierarchy"]);
  assert.equal(layout.snapshot().floating.layers.x, 1);
});
