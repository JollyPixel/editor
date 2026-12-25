// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ANIMATION_LIBRARY } from "#src/features/history/index.ts";
import { ModelHierarchy } from "#src/model/index.ts";
import { TEXTURE_SIZE } from "../../fixtures/hierarchy.ts";
import { createAnimatedModel } from "./fixtures.ts";

function createFollowing(
  options: { own?: boolean; } = {}
) {
  const model = createAnimatedModel(options);

  return {
    ...model,
    hierarchy: new ModelHierarchy({
      ...model,
      edits: model.hierarchyEdits,
      textureSize: () => TEXTURE_SIZE,
      poses: model.blocks,
      locks: { lockedBy: () => null }
    })
  };
}

describe("AnimationFollow", () => {
  test("renaming a parent remaps a shared set's tracks below it, undone with the rename", () => {
    const { hierarchy, history, setScope, ids, trackPaths, bindings } = createFollowing();
    const librarySteps = history.state(ANIMATION_LIBRARY).undoCount;

    hierarchy.rename(ids.body, "Torso");
    assert.deepEqual(bindings(), [{ path: "Body/Arm", target: "Torso/Arm" }]);
    assert.deepEqual(trackPaths(), ["Body/Arm"]);
    assert.equal(history.state(ANIMATION_LIBRARY).undoCount, librarySteps);
    assert.equal(history.state(setScope).undoCount, 0);
    assert.equal(history.state("texture").undoLabel, "Rename Body");

    assert.equal(history.undo("texture"), true);
    assert.deepEqual(bindings(), []);
    assert.equal(history.state(setScope).undoCount, 0, "the Build undo files no step in the set");
  });

  test("renaming a block renames the track paths of the model's own clips", () => {
    const { hierarchy, history, clipScope, ids, trackPaths, bindings } = createFollowing({ own: true });

    hierarchy.rename(ids.body, "Torso");
    assert.deepEqual([trackPaths(), bindings()], [["Torso/Arm"], []]);
    assert.equal(history.state(clipScope).undoCount, 0);
    assert.equal(history.undo("texture"), true);
    assert.deepEqual(trackPaths(), ["Body/Arm"]);
  });

  test("an own track no clip can fully rename is remapped instead, leaving every clip as it was", () => {
    const { hierarchy, ids, set, trackPaths, bindings } = createFollowing({ own: true });
    set.addClip({ id: "run", name: "Run", tracks: [{ path: "Body/Arm" }, { path: "Torso/Arm" }] });

    hierarchy.rename(ids.body, "Torso");

    assert.deepEqual([trackPaths(), trackPaths("run")], [["Body/Arm"], ["Body/Arm", "Torso/Arm"]]);
    assert.deepEqual(bindings(), [{ path: "Body/Arm", target: "Torso/Arm" }]);
  });

  test("a reparent remaps, moving back clears the remap, and a folder-only move writes nothing", () => {
    const { document, hierarchy, ids, bindings } = createFollowing();

    hierarchy.move(ids.arm, null);
    assert.deepEqual(bindings(), [{ path: "Body/Arm", target: "Arm" }]);
    hierarchy.move(ids.arm, ids.limbs);
    assert.deepEqual(bindings(), []);
    hierarchy.move(ids.arm, document.addFolder({ name: "Group", parentId: ids.body }));
    assert.deepEqual(bindings(), []);
  });

  test("leaves the tracks of a removed block, and every track without the animation rights", () => {
    const { access, hierarchy, ids, trackPaths, bindings } = createFollowing({ own: true });

    access.grant("hierarchy");
    hierarchy.rename(ids.body, "Torso");
    assert.deepEqual([trackPaths(), bindings()], [["Body/Arm"], []]);

    access.grant("hierarchy", "animations");
    hierarchy.rename(ids.body, "Body");
    hierarchy.remove(ids.arm, { withChildren: true });
    assert.deepEqual([trackPaths(), bindings()], [["Body/Arm"], []]);
  });
});
