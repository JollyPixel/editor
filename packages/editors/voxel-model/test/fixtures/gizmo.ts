// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { BlockTransformJSON } from "@jolly-pixel/asset.voxel-model/client";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  TransformGizmo,
  TransformSnapping,
  TransformTool,
  type TransformMode
} from "#src/features/transform/index.ts";
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import { createModelFixture } from "./model.ts";
import { buildTarget } from "./transformTargets.ts";

// CONSTANTS
const kViewport = 1_000;

export interface DragOptions {
  altKey?: boolean;
}

export function createGizmoFixture() {
  const model = createModelFixture();
  const preferences = new Preferences();
  const committed: BlockTransformJSON[] = [];
  const tool = new TransformTool({
    ...buildTarget(),
    end: (block) => committed.push(block.transform)
  });
  const snapping = new TransformSnapping({ preferences, tool });
  const threeCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  threeCamera.position.set(5, 4, 7);
  threeCamera.lookAt(0, 0, 0);
  threeCamera.updateMatrixWorld(true);
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new window.DOMRect(0, 0, kViewport, kViewport);
  const gizmo = new TransformGizmo({
    camera: { threeCamera, enabled: true },
    canvas,
    scene: model.scene,
    blocks: model.blocks,
    selection: model.selection,
    lock: {
      lockedBy: () => null,
      subscribe: () => () => undefined
    },
    live: {
      publish: () => undefined,
      clear: () => undefined
    },
    tool,
    snapping
  });

  function send(
    type: string,
    point: THREE.Vector3,
    options: DragOptions = {}
  ): void {
    const { x, y } = point.clone().project(threeCamera);
    canvas.dispatchEvent(new window.PointerEvent(type, {
      clientX: (x + 1) / 2 * kViewport,
      clientY: (1 - y) / 2 * kViewport,
      pointerId: 1,
      button: 0,
      bubbles: true,
      ...options
    }) as unknown as Event);
  }

  return {
    ...model,
    preferences,
    snapping,
    tool,
    gizmo,
    drag(
      block: ModelBlock,
      mode: TransformMode,
      handle: string,
      travel: THREE.Vector3,
      options: DragOptions = {}
    ): BlockTransformJSON {
      model.selection.select(block.uuid);
      tool.mode = mode;
      model.scene.updateMatrixWorld(true);
      const { helper, mode: controlsMode } = gizmo.activeControls;
      const picker = helper
        .getObjectByName(`transform-handle-${controlsMode}-${handle}`)
        ?.getObjectByName("transform-handle-picker");
      assert.ok(picker instanceof THREE.Mesh, `no ${handle} handle`);
      picker.geometry.computeBoundingBox();
      const from = picker.localToWorld(
        picker.geometry.boundingBox.getCenter(new THREE.Vector3())
      );
      const to = from.clone().add(travel);

      send("pointerdown", from, options);
      send("pointermove", to, options);
      send("pointerup", to, options);

      const transform = committed.at(-1);
      assert.ok(transform, "the drag committed nothing");

      return transform;
    }
  };
}
