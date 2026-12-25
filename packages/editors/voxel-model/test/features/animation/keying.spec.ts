// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { BlockTransformJSON } from "@jolly-pixel/asset.voxel-model/client";
import { KeyBindingSettings } from "@jolly-pixel/controls";

// Import Internal Dependencies
import { KeyToolController } from "#src/features/animation/keys/KeyToolController.ts";
import { MODEL_KEY_BINDINGS } from "#src/keybindings/modelActions.ts";
import { createHost } from "../../fixtures/host.ts";
import { modelShortcutLabels } from "../../fixtures/shortcuts.ts";
import {
  animationKeyAt,
  createAnimatedModel
} from "./fixtures.ts";

function createKeying(
  tick: number
) {
  const model = createAnimatedModel();
  const { blocks, ids, tab, animationSession, keyer } = model;
  tab.activate("animate");
  animationSession.seek(tick);
  const arm = blocks.get(ids.arm);
  assert.ok(arm);

  return {
    ...model,
    commit(patch: Partial<BlockTransformJSON> = {}) {
      blocks.applyTransform(arm.uuid, { ...arm.transform, ...patch });
      keyer.end(arm);
    }
  };
}

describe("AnimationKeyer", () => {
  test("keys nothing without animation rights and puts the block back on the clip's pose", () => {
    const { keyer, access, commit, armKeys, armX } = createKeying(12000);
    const before = armKeys();
    access.grant("transforms");

    commit({ position: { x: 5, y: 0, z: 0 } });

    assert.deepEqual([keyer.writable, armKeys(), armX()], [false, before, 2]);
  });

  test("keys the changed channels at the playhead's frame, as offsets from rest", () => {
    const { commit, armKeys } = createKeying(12300);

    commit({ position: { x: 5, y: 0, z: 0 }, rotation: { x: 0, y: Math.PI / 2, z: 0 } });

    assert.deepEqual(armKeys().map(({ tick, value }) => [tick, value.x]), [[0, 0], [12000, 4], [24000, 2]]);
    assert.deepEqual(armKeys("rotation"), [
      { tick: 12000, value: { x: 0, y: 90, z: 0 }, interpolation: "linear" }
    ]);
    assert.deepEqual(armKeys("scale"), []);
  });

  test("keeps the interpolation of a key it replaces", () => {
    const { set, clipId, commit, armKeys } = createKeying(0);
    set.writeKey(clipId, "Body/Arm", "position", animationKeyAt(0, 0, "step"));

    commit({ position: { x: 3, y: 0, z: 0 } });

    assert.deepEqual(armKeys()[0], animationKeyAt(0, 2, "step"));
  });

  test("puts the pose back when an edit keys nothing", () => {
    const { animationFocus, calls, commit, armKeys, armX } = createKeying(6000);
    const { frames } = calls;

    commit();
    assert.equal(calls.frames, frames + 1);
    animationFocus.focusSet("walk");
    commit({ position: { x: 9, y: 0, z: 0 } });

    assert.deepEqual([armX(), armKeys().length], [1, 2]);
  });

  test("offers every mode without a lock while animating", () => {
    const { keyer } = createKeying(0);

    assert.deepEqual([keyer.locks(), keyer.snapField], [false, "snapAnimate"]);
  });
});

describe("KeyToolController", () => {
  function createKeyTool() {
    const model = createKeying(12000);
    let updates = 0;
    const tool = new KeyToolController({
      ...createHost(),
      requestUpdate: () => {
        updates++;
      }
    });
    const keyBindings = new KeyBindingSettings({ defaults: MODEL_KEY_BINDINGS });
    const detached = [tool.shown, tool.enabled, tool.title];
    tool.key();
    tool.attach({ ...model, shortcuts: modelShortcutLabels(keyBindings) });

    return {
      ...model,
      tool,
      keyBindings,
      detached,
      steps: () => model.history.state(model.clipScope).undoCount,
      stateAfter(change: () => void) {
        const before = updates;
        change();
        assert.ok(updates > before, "the button renders again");

        return [tool.shown, tool.enabled];
      }
    };
  }

  test("keys every channel of the selected block as one undo step, and nothing elsewhere", () => {
    const { tool, selection, history, clipScope, tab, ids, steps, armKeys } = createKeyTool();
    tool.key();
    assert.equal(steps(), 0, "nothing is selected");

    selection.select(ids.arm);
    tool.key();
    assert.deepEqual(armKeys("scale"), [
      { tick: 12000, value: { x: 1, y: 1, z: 1 }, interpolation: "linear" }
    ]);
    assert.deepEqual([armKeys().length, armKeys("rotation").length], [3, 1]);
    assert.deepEqual([history.state(clipScope).undoLabel, steps()], ["Key Arm", 1]);

    history.undo(clipScope);
    assert.deepEqual([armKeys("scale"), armKeys("rotation")], [[], []]);
    tab.activate("texture");
    tool.key();
    assert.equal(steps(), 0);
  });

  test("shows in Animate, keys with a focused clip and the grant, and re-renders on change", () => {
    const { tool, detached, access, animationFocus, clipId, tab, stateAfter } = createKeyTool();
    assert.deepEqual(detached, [false, false, "Key selected block"]);
    assert.deepEqual([tool.shown, tool.enabled], [true, true]);

    assert.deepEqual(stateAfter(() => access.grant("hierarchy")), [true, false]);
    assert.deepEqual(stateAfter(() => access.grant("animations")), [true, true]);
    assert.deepEqual(stateAfter(() => animationFocus.focusSet("walk")), [true, false]);
    assert.deepEqual(stateAfter(() => animationFocus.focusClip("walk", clipId)), [true, true]);
    assert.deepEqual(stateAfter(() => tab.activate("texture")), [false, false]);
  });

  test("titles the key button with the chord the user bound", () => {
    const { tool, keyBindings, stateAfter } = createKeyTool();
    assert.equal(tool.title, "Key selected block (K)");

    stateAfter(() => keyBindings.assign("animation.key", ["j"]));
    assert.equal(tool.title, "Key selected block (J)");
    keyBindings.assign("animation.key", []);
    assert.equal(tool.title, "Key selected block");
  });
});
