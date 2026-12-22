// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PaneLayout } from "../../../src/containers/dock/PaneLayout.ts";
import type { DockAddress } from "../../../src/containers/dock/layout.ts";
import {
  columns,
  declaredLayout,
  doubled,
  groups
} from "../../fixtures/dockLayout.ts";

// CONSTANTS
const kSingle = declaredLayout({
  left: ["*general blocks", "layers"],
  right: ["inspector"]
});
const kSecondary: DockAddress = {
  dock: "left",
  column: "secondary"
};

describe("Containers.layout double docks", () => {
  const declared = doubled(kSingle);
  const base = PaneLayout.EMPTY.reconcile(declared);
  const opened = base.move("layers", kSecondary, 0);

  test("gives only double docks a secondary column", () => {
    assert.deepEqual(base.snapshot().docks.left.secondary, []);
    assert.equal(base.snapshot().docks.right.secondary, undefined);
    assert.equal(base.move("layers", { dock: "right", column: "secondary" }, 0), base);
  });

  test("a moved pane opens the secondary column and closes it by leaving", () => {
    assert.deepEqual(columns(opened.snapshot().docks.left), [
      [["general", "blocks"]],
      [["layers"]]
    ]);
    assert.deepEqual(opened.placement("layers"), {
      ...kSecondary,
      index: 0,
      count: 1,
      group: ["layers"],
      active: true
    });
    assert.deepEqual(columns(opened.move("layers", "left", 0).snapshot().docks.left), [
      [["layers"], ["general", "blocks"]],
      []
    ]);
  });

  test("moves secondary panes into an emptied primary column", () => {
    let layout = base.move("inspector", kSecondary, 0);
    layout = layout.float("layers", {});
    layout = layout.move("general", "right", 0);
    layout = layout.move("blocks", "right", 0);

    assert.deepEqual(columns(layout.snapshot().docks.left), [[["inspector"]], []]);
  });

  test("stacks, reorders and switches tabs within the secondary column", () => {
    const stacked = opened.stack("blocks", kSecondary, 0, 1);
    const shown = stacked.apply({
      type: "group",
      pane: "layers"
    });
    const reordered = opened.move("inspector", kSecondary, 1).move(
      "layers",
      kSecondary,
      2
    );

    assert.deepEqual(columns(stacked.snapshot().docks.left), [
      [["general"]],
      [["layers", "blocks"]]
    ]);
    assert.equal(shown.snapshot().docks.left.secondary?.[0].active, "layers");
    assert.deepEqual(columns(reordered.snapshot().docks.left)[1], [["inspector"], ["layers"]]);
  });

  test("hides secondary panes when the dock collapses", () => {
    const collapsed = opened.apply({
      type: "dock",
      dock: "left",
      collapsed: true
    });

    assert.equal(opened.isVisible("layers"), true);
    assert.equal(collapsed.isVisible("layers"), false);
  });

  test("places authored and stored secondary panes", () => {
    const authored = PaneLayout.EMPTY.reconcile(
      doubled(declaredLayout({ left: ["general"] }), "layers")
    );
    const stored = PaneLayout.parse(opened.serialize());
    assert.ok(stored !== null);
    const restored = stored.reconcile(declared);

    assert.deepEqual(columns(authored.snapshot().docks.left), [[["general"]], [["layers"]]]);
    assert.deepEqual(columns(restored.snapshot().docks.left), columns(opened.snapshot().docks.left));
  });

  test("returns secondary panes to the primary column when double is removed", () => {
    const { left } = opened.reconcile(kSingle).snapshot().docks;

    assert.deepEqual(columns(left), [[["general", "blocks"], ["layers"]], []]);
    assert.equal(left.secondary, undefined);
  });

  test("moves a stored secondary into an empty primary column", () => {
    const stored = base.snapshot();
    stored.docks.left = {
      groups: [],
      secondary: groups("general *blocks", "layers")
    };
    const { left } = PaneLayout.fromSnapshot(stored).reconcile(declared).snapshot().docks;

    assert.deepEqual(columns(left), [[["general", "blocks"], ["layers"]], []]);
    assert.equal(left.groups[0].active, "blocks");
  });
});
