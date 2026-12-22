// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  applyLayoutChange,
  floatPane,
  movePane,
  panePlacement,
  paneVisible,
  reconcileLayout,
  stackPane,
  type DockAddress
} from "../../../src/containers/dock/layout.ts";
import {
  parseLayout,
  serializeLayout
} from "../../../src/containers/dock/layoutParser.ts";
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
  const base = reconcileLayout(null, declared);
  const opened = movePane(base, "layers", kSecondary, 0);

  test("gives only double docks a secondary column", () => {
    assert.deepEqual(base.docks.left.secondary, []);
    assert.equal(base.docks.right.secondary, undefined);
    assert.equal(movePane(base, "layers", { dock: "right", column: "secondary" }, 0), base);
  });

  test("a moved pane opens the secondary column and closes it by leaving", () => {
    assert.deepEqual(columns(opened.docks.left), [
      [["general", "blocks"]],
      [["layers"]]
    ]);
    assert.deepEqual(panePlacement(opened, "layers"), {
      ...kSecondary,
      index: 0,
      count: 1,
      group: ["layers"],
      active: true
    });
    assert.deepEqual(columns(movePane(opened, "layers", "left", 0).docks.left), [
      [["layers"], ["general", "blocks"]],
      []
    ]);
  });

  test("moves secondary panes into an emptied primary column", () => {
    let layout = movePane(base, "inspector", kSecondary, 0);
    layout = floatPane(layout, "layers", {});
    layout = movePane(layout, "general", "right", 0);
    layout = movePane(layout, "blocks", "right", 0);

    assert.deepEqual(columns(layout.docks.left), [[["inspector"]], []]);
  });

  test("stacks, reorders and switches tabs within the secondary column", () => {
    const stacked = stackPane(opened, "blocks", kSecondary, 0, 1);
    const shown = applyLayoutChange(stacked, {
      type: "group",
      pane: "layers"
    });
    const reordered = movePane(
      movePane(opened, "inspector", kSecondary, 1),
      "layers",
      kSecondary,
      2
    );

    assert.deepEqual(columns(stacked.docks.left), [
      [["general"]],
      [["layers", "blocks"]]
    ]);
    assert.equal(shown.docks.left.secondary?.[0].active, "layers");
    assert.deepEqual(columns(reordered.docks.left)[1], [["inspector"], ["layers"]]);
  });

  test("hides secondary panes when the dock collapses", () => {
    const collapsed = applyLayoutChange(opened, {
      type: "dock",
      dock: "left",
      collapsed: true
    });

    assert.equal(paneVisible(opened, "layers"), true);
    assert.equal(paneVisible(collapsed, "layers"), false);
  });

  test("places authored and stored secondary panes", () => {
    const authored = reconcileLayout(
      null,
      doubled(declaredLayout({ left: ["general"] }), "layers")
    );
    const restored = reconcileLayout(
      parseLayout(serializeLayout(opened)),
      declared
    );

    assert.deepEqual(columns(authored.docks.left), [[["general"]], [["layers"]]]);
    assert.deepEqual(columns(restored.docks.left), columns(opened.docks.left));
  });

  test("returns secondary panes to the primary column when double is removed", () => {
    const { left } = reconcileLayout(opened, kSingle).docks;

    assert.deepEqual(columns(left), [[["general", "blocks"], ["layers"]], []]);
    assert.equal(left.secondary, undefined);
  });

  test("moves a stored secondary into an empty primary column", () => {
    const stored = structuredClone(base);
    stored.docks.left = {
      groups: [],
      secondary: groups("general *blocks", "layers")
    };
    const { left } = reconcileLayout(stored, declared).docks;

    assert.deepEqual(columns(left), [[["general", "blocks"], ["layers"]], []]);
    assert.equal(left.groups[0].active, "blocks");
  });
});
