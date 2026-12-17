// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { BlockFraming } from "#src/features/view/BlockFraming.ts";
import { lookDirection } from "#src/features/view/viewAngles.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { at } from "../../fixtures/hierarchy.ts";

interface FrameCall {
  center: THREE.Vector3;
  forward: THREE.Vector3Like | undefined;
}

function setup() {
  const fixture = createModelFixture();
  const frames: FrameCall[] = [];
  const framing = new BlockFraming({
    camera: {
      frame: (bounds, options = {}) => {
        frames.push({
          center: bounds.getCenter(new THREE.Vector3()),
          forward: options.forward
        });
      }
    },
    blocks: fixture.blocks,
    selection: fixture.selection
  });

  return {
    ...fixture,
    frames,
    framing
  };
}

describe("BlockFraming", () => {
  test("frames the given blocks and keeps the camera direction", () => {
    const { addBlock, frames, framing } = setup();
    addBlock({ transform: at(-4) });
    const right = addBlock({ transform: at(4) });

    framing.frame([right.uuid]);

    assert.equal(frames.length, 1);
    assert.ok(frames[0].center.x > 0);
    assert.equal(frames[0].forward, undefined);
  });

  test("leaves the camera alone when the given blocks have no bounds", () => {
    const { frames, framing } = setup();

    framing.frame([]);

    assert.deepEqual(frames, []);
  });

  test("frames every block when nothing is selected", () => {
    const { addBlock, frames, framing } = setup();
    addBlock({ transform: at(-4) });
    addBlock({ transform: at(4) });

    framing.frameFocus();

    assert.equal(frames.length, 1);
    assert.equal(frames[0].center.x, 0);
    assert.equal(frames[0].forward, undefined);
  });

  test("frames the selected block only", () => {
    const { addBlock, selection, frames, framing } = setup();
    addBlock({ transform: at(-4) });
    const selected = addBlock({ transform: at(4) });
    selection.select(selected.uuid);

    framing.frameFocus();

    assert.equal(frames.length, 1);
    assert.ok(frames[0].center.x > 0);
  });

  test("frames the origin of an empty model", () => {
    const { frames, framing } = setup();

    framing.frameFocus();

    assert.equal(frames.length, 1);
    assert.deepEqual(frames[0].center.toArray(), [0, 0.5, 0]);
  });

  test("looks at the focus along the angle's direction", () => {
    const { addBlock, selection, frames, framing } = setup();
    addBlock({ transform: at(-4) });
    const selected = addBlock({ transform: at(4) });
    selection.select(selected.uuid);

    framing.lookFrom("top");

    assert.equal(frames.length, 1);
    assert.ok(frames[0].center.x > 0);
    assert.deepEqual(frames[0].forward, lookDirection("top"));
  });
});
