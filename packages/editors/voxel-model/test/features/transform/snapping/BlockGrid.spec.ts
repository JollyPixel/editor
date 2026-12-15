// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { BlockTransform } from "@jolly-pixel/asset.voxel-model/client";
import type { TransformSnapOptions } from "@jolly-pixel/three";

// Import Internal Dependencies
import { BlockGrid } from "#src/features/transform/snapping/BlockGrid.ts";
import type { SnapSteps } from "#src/features/transform/snapping/TransformSnapping.ts";
import { createModelFixture } from "../../../fixtures/model.ts";

// CONSTANTS
const kFaces: SnapSteps = {
  to: "faces",
  move: 0.25,
  rotate: 1,
  size: 0.25,
  scale: 0.1
};
const kPivot: SnapSteps = {
  ...kFaces,
  to: "pivot"
};

function assertVector(
  actual: TransformSnapOptions["grid"],
  expected: [number, number, number]
): void {
  assert.ok(actual instanceof THREE.Vector3);
  const distance = actual.distanceTo(new THREE.Vector3(...expected));
  assert.ok(distance < 1e-6, `expected [${expected}], received [${actual.toArray()}]`);
}

describe("BlockGrid", () => {
  test("offsets the grid from the pivot to the low faces, or not at all for the pivot", () => {
    const block = createModelFixture().addBlock({
      transform: BlockTransform.create({
        position: { x: 3, y: 0, z: 0 },
        pivotOffset: { x: 0, y: 0.5, z: 0 },
        size: { x: 1, y: 2, z: 0.6 }
      })
    });

    assertVector(new BlockGrid(block, kFaces).move("world").grid, [0.5, 1.5, 0.3]);
    assertVector(new BlockGrid(block, kPivot).move("world").grid, [0, 0, 0]);
  });

  test("reads the turned size of a block on its side", () => {
    const block = createModelFixture().addBlock({
      transform: BlockTransform.create({
        size: { x: 1, y: 2, z: 3 },
        rotation: { x: 0, y: 0, z: Math.PI / 2 }
      })
    });

    assertVector(new BlockGrid(block, kFaces).move("world").grid, [1, 0.5, 1.5]);
  });

  test("falls back to the pivot only on the axes a rotation leaves without a flat side", () => {
    const block = createModelFixture().addBlock({
      transform: BlockTransform.create({
        size: { x: 1, y: 2, z: 1 },
        rotation: { x: 0, y: Math.PI / 6, z: 0 }
      })
    });

    assertVector(new BlockGrid(block, kFaces).move("world").grid, [0, 1, 0]);
  });

  test("rests a plane on the grid by its surface", () => {
    const block = createModelFixture().addBlock({ shape: { type: "plane" } });

    assertVector(new BlockGrid(block, kFaces).move("world").grid, [0.5, 0, 0.5]);
  });

  test("counts from the pivot of a tilted parent, and from the world under a straight one", () => {
    const tilt = Math.PI / 6;
    const cases: [number, [number, number, number]][] = [
      [0, [0, 0, 0]],
      [tilt, [0.4 * Math.cos(tilt), -0.4 * Math.sin(tilt), 0]]
    ];

    for (const [angle, expected] of cases) {
      const { addBlock } = createModelFixture();
      const parent = addBlock({
        name: "Parent",
        transform: BlockTransform.create({
          position: { x: 0.4, y: 0, z: 0.3 },
          rotation: { x: 0, y: 0, z: angle }
        })
      });
      const child = addBlock({
        name: "Child",
        parentId: parent.uuid,
        transform: BlockTransform.create({ position: { x: 1, y: 0, z: 0 } })
      });

      assertVector(new BlockGrid(child, kPivot).move("local").grid, expected);
    }
  });

  test("puts the dragged side on the world grid, in units of the block size", () => {
    const block = createModelFixture().addBlock({
      transform: BlockTransform.create({
        position: { x: 0.6, y: 0, z: 0 },
        scale: { x: 2, y: 1, z: 1 }
      })
    });

    const right = new BlockGrid(block, kFaces).size({ axis: "x", direction: 1 });
    assertVector(right.scale, [0.125, 0.25, 0.25]);
    assertVector(right.scaleGrid, [0.2, 0, 0]);
    const left = new BlockGrid(block, kFaces).size({ axis: "x", direction: -1 });
    assertVector(left.scaleGrid, [0.8, 0, 0]);
  });

  test("rounds the size itself for a tilted block, the pivot setting or every axis at once", () => {
    const { addBlock } = createModelFixture();
    const position = { x: 0.1, y: 0, z: 0 };
    const straight = addBlock({ name: "Straight", transform: BlockTransform.create({ position }) });
    const tilted = addBlock({
      name: "Tilted",
      transform: BlockTransform.create({ position, rotation: { x: 0, y: 0.3, z: 0 } })
    });
    const side = { axis: "x", direction: 1 } as const;

    for (const { scale, scaleGrid } of [
      new BlockGrid(tilted, kFaces).size(side),
      new BlockGrid(straight, kPivot).size(side),
      new BlockGrid(straight, kFaces).size(null)
    ]) {
      assertVector(scale, [0.25, 0.25, 0.25]);
      assertVector(scaleGrid, [0, 0, 0]);
    }
  });
});
