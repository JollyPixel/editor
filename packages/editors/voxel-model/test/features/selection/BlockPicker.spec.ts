// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { OrbitFlyControls } from "@jolly-pixel/backend.three";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { BlockPicker } from "#src/features/selection/BlockPicker.ts";
import type { TransformGizmo } from "#src/features/transform/index.ts";
import { createModelFixture } from "../../fixtures/model.ts";

type PickerActor = ConstructorParameters<typeof BlockPicker>[0];
type HeadlessWorldOptions = ConstructorParameters<typeof Systems.HeadlessWorld>[0];

describe("BlockPicker", () => {
  test("hovers the visible block under the pointer and selects it on click, but not during a drag", () => {
    const { blocks, selection, scene, addBlock, document } = createModelFixture();
    const mouse = {
      viewportPosition: { x: 0, y: 0 },
      wasJustPressed: () => true
    };
    const world = new Systems.HeadlessWorld({ input: { mouse } } as unknown as HeadlessWorldOptions);
    const threeCamera = new THREE.PerspectiveCamera();
    threeCamera.position.z = 5;
    threeCamera.updateMatrixWorld(true);
    const gizmo = { dragging: false };
    const picker = new BlockPicker(world.createActor("Picker") as PickerActor, {
      flyControls: { camera: { threeCamera } } as unknown as OrbitFlyControls,
      blocks,
      selection,
      gizmo: gizmo as TransformGizmo
    });
    function pick() {
      scene.updateMatrixWorld(true);
      picker.update();

      return [selection.hovered, selection.selected];
    }

    assert.deepEqual(pick(), [null, null]);
    const block = addBlock();
    assert.deepEqual(pick(), [block.uuid, block.uuid]);

    mouse.viewportPosition.x = 0.9;
    gizmo.dragging = true;
    assert.deepEqual(pick(), [block.uuid, block.uuid], "dragging the gizmo");
    gizmo.dragging = false;
    mouse.wasJustPressed = () => false;
    assert.deepEqual(pick(), [null, block.uuid], "pointer away, no click");

    mouse.viewportPosition.x = 0;
    block.visible = false;
    assert.deepEqual(pick(), [null, block.uuid], "hidden block");
    block.visible = true;
    document.remove(block.uuid);
    assert.deepEqual(pick(), [null, null], "removed block");
  });
});
