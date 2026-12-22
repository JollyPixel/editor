// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PaneLayout } from "../../../src/containers/dock/PaneLayout.ts";
import {
  GROUPED_LAYOUT,
  declaredLayout,
  groups
} from "../../fixtures/dockLayout.ts";

// CONSTANTS
const kBase = PaneLayout.EMPTY.reconcile(GROUPED_LAYOUT);

function collapse(
  dock: string
) {
  return kBase.apply({
    type: "dock",
    dock,
    collapsed: true
  });
}

function activate(
  pane: string
) {
  return kBase.apply({
    type: "group",
    pane
  });
}

describe("Containers.PaneLayout.reconcile groups", () => {
  test("builds the declared groups, the first pane active when the markup names none", () => {
    const unnamed = PaneLayout.EMPTY.reconcile(declaredLayout({ left: ["general blocks"] }));

    assert.deepEqual(kBase.snapshot().docks.left.groups, groups("general *blocks paint", "layers"));
    assert.deepEqual(kBase.snapshot().docks.right.groups, []);
    assert.equal(unnamed.snapshot().docks.left.groups[0].active, "general");
  });

  test("stored groups win over the declared grouping", () => {
    const stored = kBase.move("paint", "right", 0).stack("layers", "right", 0, 1);
    const { left, right } = stored.reconcile(GROUPED_LAYOUT).snapshot().docks;

    assert.deepEqual(left.groups, groups("general *blocks"));
    assert.deepEqual(right.groups, groups("paint *layers"));
  });

  test("a pane the store never saw joins its declared siblings", () => {
    const stored = PaneLayout.EMPTY.reconcile(declaredLayout({ left: ["general *paint"] }));

    assert.deepEqual(
      stored.reconcile(GROUPED_LAYOUT).snapshot().docks.left.groups,
      groups("general blocks *paint", "layers")
    );
  });
});

describe("Containers.PaneLayout.move groups", () => {
  test("takes the active pane out of its group and activates a neighbour", () => {
    const { left, right } = kBase.move("blocks", "right", 0).snapshot().docks;

    assert.deepEqual(left.groups[0], groups("general *paint")[0]);
    assert.deepEqual(right.groups, groups("blocks"));
  });

  test("does not shift the index past a group that keeps its slot", () => {
    assert.deepEqual(
      kBase.move("general", "left", 1).snapshot().docks.left.groups,
      groups("*blocks paint", "general", "layers")
    );
  });

  test("moving or stacking into a collapsed dock opens it", () => {
    assert.equal(collapse("right").move("layers", "right", 0).snapshot().docks.right.collapsed, false);
    assert.equal(collapse("left").stack("layers", "left", 0, 0).snapshot().docks.left.collapsed, false);
  });
});

describe("Containers.PaneLayout.stack", () => {
  test("joins a lone pane into a group and makes it active", () => {
    assert.deepEqual(
      kBase.stack("layers", "left", 0, 1).snapshot().docks.left.groups,
      groups("general *layers blocks paint")
    );
  });

  test("accounts for the slot its own lone pane leaves behind", () => {
    const split = kBase.move("paint", "left", 0);

    assert.deepEqual(
      split.stack("paint", "left", 2, 0).snapshot().docks.left.groups,
      groups("general *blocks", "*paint layers")
    );
  });

  test("reorders inside a group using an index that counts the pane, keeping its active pane", () => {
    assert.deepEqual(
      kBase.stack("general", "left", 0, 3).snapshot().docks.left.groups[0],
      groups("*blocks paint general")[0]
    );
  });

  test("docks a floating pane into a group", () => {
    const stacked = kBase.float("layers", { x: 4 }).stack("layers", "left", 0, 0);

    assert.deepEqual(stacked.snapshot().floating, {});
    assert.deepEqual(stacked.snapshot().docks.left.groups, groups("*layers general blocks paint"));
  });

  test("ignores its own lone slot and an unknown target", () => {
    assert.equal(kBase.stack("layers", "left", 1, 0), kBase);
    assert.equal(kBase.stack("layers", "left", 9, 0), kBase);
    assert.equal(kBase.stack("layers", "missing", 0, 0), kBase);
  });
});

test("Containers.PaneLayout.join adds a last tab, or a slot in an empty column", () => {
  const occupied = kBase.move("paint", "right", 0);

  assert.deepEqual(
    occupied.join("layers", "right").snapshot().docks.right.groups,
    groups("paint *layers")
  );
  assert.deepEqual(kBase.join("layers", "right").snapshot().docks.right.groups, groups("layers"));
});

describe("Containers group visibility", () => {
  test("activates a pane inside its group, or returns the same snapshot", () => {
    const next = activate("paint");

    assert.deepEqual(next.activePanes(), ["paint", "layers"]);
    assert.deepEqual(kBase.activePanes(), ["blocks", "layers"]);
    assert.equal(activate("blocks"), kBase);
    assert.equal(activate("missing"), kBase);
  });

  test("shows only the active pane of a group", () => {
    assert.equal(kBase.isVisible("blocks"), true);
    assert.equal(kBase.isVisible("paint"), false);
    assert.deepEqual(kBase.placement("paint"), {
      dock: "left",
      column: "primary",
      index: 0,
      count: 2,
      group: ["general", "blocks", "paint"],
      active: false
    });
  });

  test("hides every pane of a collapsed dock", () => {
    assert.equal(collapse("left").isVisible("blocks"), false);
    assert.equal(collapse("left").isVisible("layers"), false);
  });

  test("hides a folded lone pane but not a folded grouped one", () => {
    for (const [pane, visible] of [["layers", false], ["blocks", true]] as const) {
      const folded = kBase.apply({
        type: "pane",
        pane,
        collapsed: true
      });

      assert.equal(folded.isVisible(pane), visible, pane);
    }
  });

  test("shows a floating pane and hides an unknown one", () => {
    assert.equal(kBase.float("paint", {}).isVisible("paint"), true);
    assert.equal(kBase.isVisible("missing"), false);
  });
});
