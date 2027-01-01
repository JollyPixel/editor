// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import type { SceneAction } from "#src/keybindings/sceneActions.ts";
import { sceneShortcuts } from "#src/keybindings/sceneShortcuts.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";
import {
  actorNames,
  createSceneEditing
} from "../helpers/sceneEditing.ts";

function setup() {
  const scene = createSceneEditing();
  scene.document.addActor({ id: "crate", name: "Crate" });
  scene.selection.select(["crate"]);
  const calls: string[] = [];
  const mover = {
    dragging: false,
    dropToGround: () => calls.push("drop") > 0
  };
  const shortcuts = sceneShortcuts({
    ...scene,
    mover,
    hideOverlays: () => calls.push("hide"),
    frameSelection: () => calls.push("frame")
  });

  return {
    ...scene,
    calls,
    mover,
    press: (action: SceneAction) => shortcuts[action](new KeyboardEvent("keydown"))
  };
}

describe("sceneShortcuts", () => {
  test("clears the selection, then passes the key on, as it does during an actor drag", () => {
    const { selection, mover, press } = setup();

    mover.dragging = true;
    assert.equal(press("edit.deselect"), false);
    assert.deepEqual(selection.ids, ["crate"]);

    mover.dragging = false;
    assert.equal(press("edit.deselect"), true);
    assert.deepEqual(selection.ids, []);
    assert.equal(press("edit.deselect"), false);
  });

  test("duplicates, deletes, undoes and redoes, passing the key on without a selection", () => {
    const { document, press } = setup();

    assert.equal(press("edit.duplicate"), true);
    assert.deepEqual(actorNames(document), ["Crate", "Crate (1)"]);
    assert.equal(press("edit.delete"), true);
    assert.deepEqual(actorNames(document), ["Crate"]);
    assert.deepEqual([press("edit.delete"), press("edit.duplicate")], [false, false]);

    press("edit.undo");
    assert.deepEqual(actorNames(document), ["Crate", "Crate (1)"]);
    press("edit.redo");
    assert.deepEqual(actorNames(document), ["Crate"]);
  });

  test("switches the gizmo and its snapping, drops to the ground and frames the selection", () => {
    const { gizmo, preferences, calls, press } = setup();

    for (const mode of ["rotate", "scale", "translate"] as const) {
      press(`gizmo.${mode}`);
      assert.equal(gizmo.mode, mode);
    }
    for (const space of ["local", "world"]) {
      press("gizmo.space");
      assert.equal(gizmo.space, space);
    }
    press("gizmo.snap");
    assert.equal(preferences.values(SCENE_PREFERENCES).snap, true);

    assert.equal(press("edit.dropToGround"), true);
    press("view.frame");
    press("view.hideOverlays");
    assert.deepEqual(calls, ["drop", "frame", "hide"]);
  });
});
