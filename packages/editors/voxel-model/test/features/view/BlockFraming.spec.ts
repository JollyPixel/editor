// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { BlockFraming } from "#src/features/view/BlockFraming.ts";
import {
  VIEW_ANGLES,
  VIEW_ANGLE_NAMES,
  lookDirection,
  type ViewAngle
} from "#src/features/view/viewAngles.ts";
import { at } from "../../fixtures/blocks.ts";
import { createModelFixture } from "../../fixtures/model.ts";

type FrameCall = [center: number[], forward: THREE.Vector3Like | undefined];

describe("BlockFraming", () => {
  test("frames the given blocks, the selected one, every block or the origin of an empty model", () => {
    const { blocks, selection, addBlock } = createModelFixture();
    const frames: FrameCall[] = [];
    const framing = new BlockFraming({
      flyControls: {
        frame: (bounds, options = {}) => {
          frames.push([bounds.getCenter(new THREE.Vector3()).toArray(), options.forward]);
        }
      },
      blocks,
      selection
    });
    function framed(
      frame: () => void
    ): FrameCall[] {
      frame();

      return frames.splice(0);
    }

    assert.deepEqual(framed(() => framing.frameFocus()), [[[0, 0.5, 0], undefined]]);
    addBlock({ transform: at(-4) });
    const right = addBlock({ transform: at(4) });
    assert.deepEqual(framed(() => framing.frame([])), [], "no bounds leave the camera alone");
    assert.deepEqual(framed(() => framing.frame([right.uuid])), [[[4, 0, 0], undefined]]);
    assert.deepEqual(framed(() => framing.frameFocus()), [[[0, 0, 0], undefined]]);
    selection.select(right.uuid);
    assert.deepEqual(framed(() => framing.frameFocus()), [[[4, 0, 0], undefined]]);
    assert.deepEqual(framed(() => framing.lookFrom("top")), [[[4, 0, 0], lookDirection("top")]]);
  });
});

describe("view angles", () => {
  test("look at the model from each side, along the yaw and pitch an upright camera reads", () => {
    const sides: Record<ViewAngle, THREE.Vector3Tuple> = {
      front: [0, 0, -1],
      back: [0, 0, 1],
      left: [1, 0, 0],
      right: [-1, 0, 0],
      top: [0, -1, 0],
      bottom: [0, 1, 0],
      threeQuarter: [-1, -1, -1]
    };

    for (const angle of VIEW_ANGLE_NAMES) {
      const direction = new THREE.Vector3().copy(lookDirection(angle));
      const side = new THREE.Vector3(...sides[angle]).normalize();
      const { x: pitch, y: yaw } = new THREE.Euler(0, 0, 0, "YXZ").setFromRotationMatrix(
        new THREE.Matrix4().lookAt(new THREE.Vector3(), direction, new THREE.Vector3(0, 1, 0))
      );
      const expected = VIEW_ANGLES[angle];

      assert.ok(Math.abs(direction.length() - 1) < 1e-9, angle);
      assert.ok(direction.distanceTo(side) < 0.02, `${angle} looks along ${direction.toArray()}`);
      assert.ok(Math.abs(pitch - expected.pitch) < 1e-6, `${angle} pitch ${pitch}`);
      assert.ok(Math.cos(yaw - expected.yaw) > 1 - 1e-9, `${angle} yaw ${yaw}`);
    }
  });
});
