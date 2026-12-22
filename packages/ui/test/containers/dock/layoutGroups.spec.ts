// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  activePanes,
  applyLayoutChange,
  floatPane,
  joinLastGroup,
  movePane,
  panePlacement,
  paneVisible,
  reconcileLayout,
  stackPane
} from "../../../src/containers/dock/layout.ts";
import {
  GROUPED_LAYOUT,
  declaredLayout,
  groups
} from "../../fixtures/dockLayout.ts";

// CONSTANTS
const kBase = reconcileLayout(null, GROUPED_LAYOUT);

function collapse(
  dock: string
) {
  return applyLayoutChange(kBase, {
    type: "dock",
    dock,
    collapsed: true
  });
}

function activate(
  pane: string
) {
  return applyLayoutChange(kBase, {
    type: "group",
    pane
  });
}

describe("Containers.reconcileLayout groups", () => {
  test("builds the declared groups, the first pane active when the markup names none", () => {
    const unnamed = reconcileLayout(null, declaredLayout({ left: ["general blocks"] }));

    assert.deepEqual(kBase.docks.left.groups, groups("general *blocks paint", "layers"));
    assert.deepEqual(kBase.docks.right.groups, []);
    assert.equal(unnamed.docks.left.groups[0].active, "general");
  });

  test("stored groups win over the declared grouping", () => {
    const stored = stackPane(movePane(kBase, "paint", "right", 0), "layers", "right", 0, 1);
    const { left, right } = reconcileLayout(stored, GROUPED_LAYOUT).docks;

    assert.deepEqual(left.groups, groups("general *blocks"));
    assert.deepEqual(right.groups, groups("paint *layers"));
  });

  test("a pane the store never saw joins its declared siblings", () => {
    const stored = reconcileLayout(null, declaredLayout({ left: ["general *paint"] }));

    assert.deepEqual(
      reconcileLayout(stored, GROUPED_LAYOUT).docks.left.groups,
      groups("general blocks *paint", "layers")
    );
  });
});

describe("Containers.movePane groups", () => {
  test("takes the active pane out of its group and activates a neighbour", () => {
    const { left, right } = movePane(kBase, "blocks", "right", 0).docks;

    assert.deepEqual(left.groups[0], groups("general *paint")[0]);
    assert.deepEqual(right.groups, groups("blocks"));
  });

  test("does not shift the index past a group that keeps its slot", () => {
    assert.deepEqual(
      movePane(kBase, "general", "left", 1).docks.left.groups,
      groups("*blocks paint", "general", "layers")
    );
  });

  test("moving or stacking into a collapsed dock opens it", () => {
    assert.equal(movePane(collapse("right"), "layers", "right", 0).docks.right.collapsed, false);
    assert.equal(stackPane(collapse("left"), "layers", "left", 0, 0).docks.left.collapsed, false);
  });
});

describe("Containers.stackPane", () => {
  test("joins a lone pane into a group and makes it active", () => {
    assert.deepEqual(
      stackPane(kBase, "layers", "left", 0, 1).docks.left.groups,
      groups("general *layers blocks paint")
    );
  });

  test("accounts for the slot its own lone pane leaves behind", () => {
    const split = movePane(kBase, "paint", "left", 0);

    assert.deepEqual(
      stackPane(split, "paint", "left", 2, 0).docks.left.groups,
      groups("general *blocks", "*paint layers")
    );
  });

  test("reorders inside a group using an index that counts the pane, keeping its active pane", () => {
    assert.deepEqual(
      stackPane(kBase, "general", "left", 0, 3).docks.left.groups[0],
      groups("*blocks paint general")[0]
    );
  });

  test("docks a floating pane into a group", () => {
    const stacked = stackPane(floatPane(kBase, "layers", { x: 4 }), "layers", "left", 0, 0);

    assert.deepEqual(stacked.floating, {});
    assert.deepEqual(stacked.docks.left.groups, groups("*layers general blocks paint"));
  });

  test("ignores its own lone slot and an unknown target", () => {
    assert.equal(stackPane(kBase, "layers", "left", 1, 0), kBase);
    assert.equal(stackPane(kBase, "layers", "left", 9, 0), kBase);
    assert.equal(stackPane(kBase, "layers", "missing", 0, 0), kBase);
  });
});

test("Containers.joinLastGroup adds a last tab, or a slot in an empty column", () => {
  const occupied = movePane(kBase, "paint", "right", 0);

  assert.deepEqual(
    joinLastGroup(occupied, "layers", "right").docks.right.groups,
    groups("paint *layers")
  );
  assert.deepEqual(joinLastGroup(kBase, "layers", "right").docks.right.groups, groups("layers"));
});

describe("Containers group visibility", () => {
  test("activates a pane inside its group, or returns the same snapshot", () => {
    const next = activate("paint");

    assert.deepEqual(activePanes(next), ["paint", "layers"]);
    assert.deepEqual(activePanes(kBase), ["blocks", "layers"]);
    assert.equal(activate("blocks"), kBase);
    assert.equal(activate("missing"), kBase);
  });

  test("shows only the active pane of a group", () => {
    assert.equal(paneVisible(kBase, "blocks"), true);
    assert.equal(paneVisible(kBase, "paint"), false);
    assert.deepEqual(panePlacement(kBase, "paint"), {
      dock: "left",
      column: "primary",
      index: 0,
      count: 2,
      group: ["general", "blocks", "paint"],
      active: false
    });
  });

  test("hides every pane of a collapsed dock", () => {
    assert.equal(paneVisible(collapse("left"), "blocks"), false);
    assert.equal(paneVisible(collapse("left"), "layers"), false);
  });

  test("hides a folded lone pane but not a folded grouped one", () => {
    for (const [pane, visible] of [["layers", false], ["blocks", true]] as const) {
      const folded = applyLayoutChange(kBase, {
        type: "pane",
        pane,
        collapsed: true
      });

      assert.equal(paneVisible(folded, pane), visible, pane);
    }
  });

  test("shows a floating pane and hides an unknown one", () => {
    assert.equal(paneVisible(floatPane(kBase, "paint", {}), "paint"), true);
    assert.equal(paneVisible(kBase, "missing"), false);
  });
});
