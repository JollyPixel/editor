// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { BlockTransformJSON } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  AnimationFollow,
  followingHierarchyEdits
} from "#src/features/animation/library/AnimationFollow.ts";
import { ANIMATION_LIBRARY } from "#src/features/history/index.ts";
import { ModelHierarchy } from "#src/model/index.ts";
import { createAnimatedModel } from "./fixtures.ts";
import { NO_LOCKS } from "../../fixtures/model.ts";

function createFollowing(
  options: { own?: boolean; } = {}
) {
  const model = createAnimatedModel(options);
  const { document, animations, history } = model;
  function storedTransform(
    uuid: string
  ): BlockTransformJSON {
    const block = document.tree.nodes.block(uuid);
    assert.ok(block);

    return block.transform;
  }
  const hierarchy = new ModelHierarchy({
    document,
    edits: followingHierarchyEdits(history, new AnimationFollow({ document, animations })),
    textureSize: () => {
      return { x: 256, y: 256 };
    },
    poses: {
      under: storedTransform,
      mirror: () => [],
      centeredOn: storedTransform
    },
    access: model.access,
    locks: NO_LOCKS
  });

  return {
    ...model,
    hierarchy,
    trackPaths: () => {
      const clip = model.set.set.clip(model.clipId);
      assert.ok(clip);

      return clip.toJSON().tracks.map(({ path }) => path);
    },
    bindings: () => document.tree.animationSets.get("walk")?.bindings ?? []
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
    assert.equal(
      history.state(setScope).undoCount,
      0,
      "the Build undo files no step in the set"
    );
  });

  test("renaming a block renames the track paths of the model's own clips", () => {
    const following = createFollowing({ own: true });
    const { hierarchy, history, ids, trackPaths, bindings } = following;

    hierarchy.rename(ids.body, "Torso");
    assert.deepEqual(trackPaths(), ["Torso/Arm"]);
    assert.deepEqual(bindings(), []);
    assert.equal(history.state(following.clipScope).undoCount, 0);

    assert.equal(history.undo("texture"), true);
    assert.deepEqual(trackPaths(), ["Body/Arm"]);
  });

  test("an own track no clip can fully rename is remapped instead, leaving every clip as it was", () => {
    const { hierarchy, ids, set, trackPaths, bindings } = createFollowing({ own: true });
    set.addClip({ id: "run", name: "Run", tracks: [{ path: "Body/Arm" }, { path: "Torso/Arm" }] });

    hierarchy.rename(ids.body, "Torso");
    assert.deepEqual(trackPaths(), ["Body/Arm"]);
    assert.deepEqual(set.set.clip("run")?.toJSON().tracks.map(({ path }) => path), ["Body/Arm", "Torso/Arm"]);
    assert.deepEqual(bindings(), [{ path: "Body/Arm", target: "Torso/Arm" }]);
  });

  test("a reparent remaps, moving back clears the remap, and a folder-only move writes nothing", () => {
    const { document, hierarchy, ids, bindings } = createFollowing();
    const node = document.tree.nodes.get(ids.arm);
    assert.ok(node);
    const limbs = node.parentId;

    hierarchy.move(ids.arm, null);
    assert.deepEqual(bindings(), [{ path: "Body/Arm", target: "Arm" }]);

    hierarchy.move(ids.arm, limbs);
    assert.deepEqual(bindings(), []);

    const group = document.addFolder({ name: "Group", parentId: ids.body });
    assert.ok(group !== null);
    hierarchy.move(ids.arm, group);
    assert.deepEqual(bindings(), []);
  });
});
