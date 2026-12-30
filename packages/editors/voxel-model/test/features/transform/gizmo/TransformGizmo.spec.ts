// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockTransform,
  type BlockTransformJSON
} from "@jolly-pixel/asset.voxel-model/client";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  TransformGizmo,
  TransformLock,
  TransformSnapping,
  TransformTool,
  type TransformMode
} from "#src/features/transform/index.ts";
import { VOXEL_MODEL_PREFERENCES } from "#src/preferences.ts";
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import { createRoom } from "../../../fixtures/room.ts";
import { createModelFixture } from "../../../fixtures/model.ts";
import { buildTarget } from "../../../fixtures/transformTargets.ts";

// CONSTANTS
const kViewport = 1_000;

interface GizmoDrag {
  mode: TransformMode;
  handle?: string;
  travel: number;
  altKey?: boolean;
}

interface SnapCase extends GizmoDrag {
  title: string;
  transform?: Partial<BlockTransformJSON>;
  preferences?: Partial<typeof VOXEL_MODEL_PREFERENCES.defaults>;
  position: number;
  size?: number;
  pivot?: number;
}

function createGizmo() {
  const model = createModelFixture();
  const room = createRoom();
  const preferences = new Preferences();
  const committed: BlockTransformJSON[] = [];
  const live: Array<number | null> = [];
  const tool = new TransformTool({
    ...buildTarget(),
    end: (block) => committed.push(block.transform)
  });
  const threeCamera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  threeCamera.position.set(5, 4, 7);
  threeCamera.lookAt(0, 0, 0);
  threeCamera.updateMatrixWorld(true);
  const flyControls = { camera: { threeCamera }, enabled: true };
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () => new window.DOMRect(0, 0, kViewport, kViewport);
  const gizmo = new TransformGizmo({
    flyControls,
    canvas,
    scene: model.scene,
    blocks: model.blocks,
    selection: model.selection,
    lock: new TransformLock({ room }),
    live: {
      publish: (_uuid, { position }) => live.push(position.x),
      clear: () => live.push(null)
    },
    tool,
    snapping: new TransformSnapping({ preferences, tool })
  });

  function drag(
    block: ModelBlock,
    options: GizmoDrag
  ): BlockTransformJSON {
    const { mode, handle = "x-positive", travel, altKey = false } = options;
    model.selection.select(block.uuid);
    tool.mode = mode;
    model.scene.updateMatrixWorld(true);
    const { helper, mode: controlsMode } = gizmo.controls;
    const picker = helper
      .getObjectByName(`transform-handle-${controlsMode}-${handle}`)
      ?.getObjectByName("transform-handle-picker");
    assert.ok(picker instanceof THREE.Mesh, `no ${handle} handle`);
    picker.geometry.computeBoundingBox();
    const from = picker.localToWorld(picker.geometry.boundingBox.getCenter(new THREE.Vector3()));
    const to = from.clone().add(new THREE.Vector3(travel, 0, 0));

    for (const [type, point] of [["pointerdown", from], ["pointermove", to], ["pointerup", to]] as const) {
      const { x, y } = point.clone().project(threeCamera);
      canvas.dispatchEvent(new window.PointerEvent(type, {
        clientX: (x + 1) / 2 * kViewport,
        clientY: (1 - y) / 2 * kViewport,
        pointerId: 1,
        button: 0,
        bubbles: true,
        altKey
      }) as unknown as Event);
      if (type === "pointermove") {
        assert.deepEqual([gizmo.dragging, flyControls.enabled], [true, false], "the drag holds the camera");
      }
    }
    assert.deepEqual([gizmo.dragging, flyControls.enabled], [false, true]);
    const transform = committed.at(-1);
    assert.ok(transform, "the drag committed nothing");

    return transform;
  }

  return { ...model, room, preferences, tool, gizmo, live, drag };
}

describe("TransformGizmo", () => {
  test("shows no handle while a lock, the role or the owner forbids it", () => {
    const { addBlock, selection, tool, gizmo, room, scene } = createGizmo();
    const block = addBlock();
    const { target } = tool;
    const { controls } = gizmo;
    function shown() {
      return [controls.enabled, block.pivotMarkerVisible];
    }

    tool.mode = "pivot";
    selection.select(block.uuid);
    assert.deepEqual(shown(), [true, true]);

    tool.use({ ...target, locks: ({ uuid }) => uuid === block.uuid });
    assert.deepEqual(shown(), [false, false], "locked in the model");
    tool.use({ ...target, writable: false });
    assert.equal(controls.enabled, false, "read only");
    tool.use(target);
    assert.deepEqual(shown(), [true, true]);

    room.seedPeer("bob");
    room.patchPeerPresence("bob", { transformLock: block.uuid });
    assert.equal(controls.enabled, false, "dragged by a peer");
    room.patchPeerPresence("bob", { transformLock: null });
    assert.equal(controls.enabled, true);

    gizmo.enabled = false;
    assert.deepEqual(shown(), [false, false], "disabled");
    gizmo.enabled = true;
    assert.deepEqual(shown(), [true, true]);
    selection.select(null);
    assert.deepEqual(shown(), [false, false], "nothing selected");

    gizmo.dispose();
    selection.select(block.uuid);
    assert.equal(controls.enabled, false);
    assert.equal(scene.getObjectById(controls.helper.id), undefined);
  });

  test("streams the drag to peers and tells listeners which block moves", () => {
    const { addBlock, gizmo, live, drag } = createGizmo();
    const block = addBlock();
    const moved = new Set<ModelBlock>();
    gizmo.on("change", (changed) => moved.add(changed));

    drag(block, { mode: "pos", travel: 1 });

    assert.deepEqual([live.at(-2), live.at(-1)], [1, null]);
    assert.deepEqual([...moved], [block]);
  });
});

describe("TransformGizmo snapping", () => {
  const kOffGrid = {
    position: { x: 0.07, y: 0, z: 0 },
    size: { x: 0.6, y: 1, z: 1 }
  };
  const kCases: SnapCase[] = [
    {
      title: "moves a block by its faces",
      transform: kOffGrid,
      mode: "pos",
      travel: 1,
      position: 1.05,
      size: 0.6
    },
    {
      title: "moves freely while Alt is held",
      transform: kOffGrid,
      mode: "pos",
      travel: 0.1,
      altKey: true,
      position: 0.17,
      size: 0.6
    },
    {
      title: "moves freely once snapping is off",
      mode: "pos",
      travel: 0.1,
      preferences: { snap: false },
      position: 0.1
    },
    {
      title: "uses the steps of the preferences",
      mode: "pos",
      travel: 1.2,
      preferences: { snapTo: "pivot", snapMove: 2 },
      position: 2
    },
    {
      title: "stretches the right side onto the grid",
      mode: "size",
      travel: 0.8,
      position: 0.375,
      size: 1.75
    },
    {
      title: "stretches the left side onto the grid",
      mode: "size",
      handle: "x-negative",
      travel: -0.8,
      position: -0.375,
      size: 1.75
    },
    {
      title: "leaves a pivot the modeler moved in place while stretching",
      transform: { pivotOffset: { x: -0.5, y: 0, z: 0 } },
      mode: "size",
      travel: 1,
      position: 0,
      size: 2,
      pivot: -1
    },
    {
      title: "stretches freely by the pointer travel with snapping off",
      mode: "size",
      travel: 0.3,
      preferences: { snap: false },
      position: 0.15,
      size: 1.3
    },
    {
      title: "keeps a block one hundredth thick when a side is pushed through the other",
      mode: "size",
      travel: -3,
      preferences: { snap: false },
      position: -0.495,
      size: 0.01
    },
    {
      title: "puts a dragged pivot on the grid and leaves the block",
      mode: "pivot",
      travel: 0.45,
      position: 0.5,
      pivot: 0.5
    }
  ];

  for (const { title, transform, preferences, position, size = 1, pivot = 0, ...options } of kCases) {
    test(title, () => {
      const gizmo = createGizmo();
      gizmo.preferences.update(VOXEL_MODEL_PREFERENCES, preferences ?? {});
      const block = gizmo.addBlock({ transform: BlockTransform.create(transform) });

      const dragged = gizmo.drag(block, options);

      for (const [actual, expected] of [
        [dragged.position, [position, 0, 0]],
        [dragged.size, [size, 1, 1]],
        [dragged.pivotOffset, [pivot, 0, 0]]
      ] as const) {
        const distance = new THREE.Vector3(...expected).distanceTo(actual);
        assert.ok(distance < 1e-6, `expected ${expected}, received ${JSON.stringify(actual)}`);
      }
    });
  }
});
