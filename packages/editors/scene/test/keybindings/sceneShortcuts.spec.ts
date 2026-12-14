// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { sceneShortcuts } from "../../src/keybindings/sceneShortcuts.ts";
import { GizmoSettings } from "../../src/features/viewport/transform/GizmoSettings.ts";
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";

// CONSTANTS
const kKey = new KeyboardEvent("keydown");

function setup() {
  const selection = new SelectionStore(new SceneDocument(), NO_EXPANDED_ACTORS);
  selection.select(["crate"]);
  const mover = {
    dragging: false,
    dropToGround: () => false
  };
  const shortcuts = sceneShortcuts({
    actions: {
      undo: () => true,
      redo: () => true,
      canEditSelection: () => true,
      duplicateSelection: () => [],
      removeSelection: () => void 0
    },
    gizmo: new GizmoSettings(),
    preferences: new Preferences(),
    mover,
    selection,
    frameSelection: () => void 0
  });

  return {
    selection,
    mover,
    deselect: () => shortcuts["edit.deselect"](kKey)
  };
}

describe("sceneShortcuts edit.deselect", () => {
  test("clears the selection, then passes the key on", () => {
    const { selection, deselect } = setup();

    assert.equal(deselect(), true);
    assert.deepEqual(selection.ids, []);
    assert.equal(deselect(), false);
  });

  test("leaves Escape to cancel an actor drag", () => {
    const { selection, mover, deselect } = setup();
    mover.dragging = true;

    assert.equal(deselect(), false);
    assert.deepEqual(selection.ids, ["crate"]);
  });
});
