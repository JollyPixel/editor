// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockShapeRegistry,
  ShapeOccupancy,
  VoxelRotation,
  VoxelTransform
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import type { VoxelPaint } from "../../../../src/features/painting/model/BrushStroke.ts";
import { resolveBrushOrientation } from "../../../../src/features/painting/model/brushOrientation.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();
const kHeadings = [[0, 1], [0, -1], [1, 0], [-1, 0]];

function cameraLookingAt(
  x: number,
  y: number,
  z: number
): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 100);
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld(true);

  return camera;
}

function autoOccupancy(
  camera: THREE.Camera,
  shapeId: string,
  flipY: boolean
): ShapeOccupancy {
  const shape = kShapes.get(shapeId);
  assert.ok(shape);

  return ShapeOccupancy.fromShape(
    shape,
    new VoxelTransform(resolveBrushOrientation(camera, "auto", flipY, shapeId))
  );
}

describe("resolveBrushOrientation", () => {
  test("auto places the high stair step away from every camera heading", () => {
    for (const id of ["stair", "stairCornerOuter", "stairCornerPeak"]) {
      for (const [x, z] of kHeadings) {
        for (const flipY of [false, true]) {
          const occupancy = autoOccupancy(cameraLookingAt(x, -1, z), id, flipY);
          const y = flipY ? 0.25 : 0.75;
          for (const side of [1, -1]) {
            assert.equal(
              occupancy.contains([
                0.5 + (side * x * 0.25) + (z * 0.25),
                y,
                0.5 + (side * z * 0.25) - (x * 0.25)
              ]),
              side === 1,
              `${id} side ${side} looking ${x},${z}, flipped ${flipY}`
            );
          }
        }
      }
    }
  });

  test("auto aligns an outer stair with its flipped slab-notch complement", () => {
    for (const [x, z] of kHeadings) {
      const camera = cameraLookingAt(x, -1, z);

      assert.ok(
        autoOccupancy(camera, "stairCornerOuter", false).complements(
          autoOccupancy(camera, "slabNotch", true)
        ),
        `${x},${z}`
      );
    }
  });

  test("auto quantizes to the horizontal axis the view leans on, z on a diagonal", () => {
    const cases: [[number, number, number], VoxelPaint["rotation"]][] = [
      [[0, 0, 10], VoxelRotation.None],
      [[0, 0, -10], VoxelRotation.Deg180],
      [[10, 0, 0], VoxelRotation.CCW90],
      [[-10, 0, 0], VoxelRotation.CW90],
      [[1, -20, 10], VoxelRotation.None],
      [[10, 0, 10], VoxelRotation.None]
    ];

    for (const shapeId of ["cube", "ramp", "stair", "custom-shape"]) {
      for (const [target, expected] of cases) {
        assert.equal(
          resolveBrushOrientation(cameraLookingAt(...target), "auto", false, shapeId).rotation,
          expected,
          `${shapeId} looking at ${target}`
        );
      }
    }
  });

  test("returns an explicit rotation untouched, whatever the camera does", () => {
    for (const shapeId of ["stairCornerOuter", "stairCornerPeak", "slabNotch"]) {
      for (const rotation of Object.values(VoxelRotation)) {
        assert.deepEqual(
          resolveBrushOrientation(cameraLookingAt(0, 10, 10), rotation, false, shapeId),
          { rotation, flipY: false }
        );
      }
    }
  });

  test("flips when forced, or in auto while the camera looks upwards", () => {
    const up = cameraLookingAt(0, 10, 1);
    const down = cameraLookingAt(0, -10, 1);

    for (const shapeId of ["cube", "stairCornerOuter", "stairCornerPeak"]) {
      assert.equal(resolveBrushOrientation(up, "auto", false, shapeId).flipY, true, shapeId);
    }
    assert.equal(resolveBrushOrientation(down, "auto", false).flipY, false);
    assert.equal(resolveBrushOrientation(down, "auto", true).flipY, true);
    assert.equal(resolveBrushOrientation(down, VoxelRotation.None, true).flipY, true);
  });
});
