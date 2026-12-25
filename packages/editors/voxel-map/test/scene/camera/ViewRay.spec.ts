// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  ViewRay,
  type ViewFocusOptions
} from "../../../src/scene/camera/ViewRay.ts";
import { cell } from "../../helpers/voxels.ts";

type Point = [x: number, y: number, z: number];

function aim(
  position: Point,
  target: Point = [position[0], 0, position[2]],
  groundPlaneSize?: number
): ViewRay {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld(true);

  return new ViewRay({
    camera,
    groundPlaneSize
  });
}

function createBlock(
  x: number,
  y: number,
  z: number
): THREE.Object3D {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
  mesh.updateMatrixWorld(true);

  return new THREE.Group().add(mesh);
}

describe("ViewRay.cast", () => {
  test("reports the solid met under the screen center, else the ground plane", () => {
    const viewRay = aim([0.5, 10, 0.5]);

    const solid = viewRay.cast(createBlock(0, 0, 0));
    assert.equal(solid?.ground, false);
    assert.ok(Math.abs(solid.point.y - 1) < 1e-6);
    assert.ok(Math.abs(solid.distance - 9) < 1e-6);

    const ground = viewRay.cast(new THREE.Group());
    assert.equal(ground?.ground, true);
    assert.equal(ground.point.y, 0);
    assert.deepEqual(ground.normal.toArray(), [0, 1, 0]);
  });

  test("returns null past the ground plane, or when the ray leaves the world", () => {
    assert.equal(aim([0, 10, 0], [40, 0, 0], 10).cast(null), null);
    assert.equal(aim([0, 10, 0], [0, 20, 0]).cast(null), null);
  });
});

describe("ViewRay.focusPoint", () => {
  test("lands on the cell the camera is aimed at, kept in range along the ray", () => {
    const cases: [string, ViewRay, THREE.Object3D | null, ViewFocusOptions, Point][] = [
      ["on top of a solid", aim([3.5, 10, 4.5]), createBlock(3, 0, 4), {}, [3, 1, 4]],
      ["on the ground", aim([6.5, 10, 2.5]), new THREE.Group(), {}, [6, 0, 2]],
      ["on the ground, far from the origin", aim([64.5, 18, -32.5]), null, {}, [64, 0, -33]],
      ["beyond maxDistance", aim([0.5, 200, 0.5]), null, { maxDistance: 64 }, [0, 136, 0]],
      [
        "ahead when nothing is hit",
        aim([0.5, 4, 0.5], [0.5, 4, -10]),
        null,
        { fallbackDistance: 12 },
        [0, 4, -12]
      ]
    ];

    for (const [title, viewRay, solid, options, expected] of cases) {
      assert.deepEqual(viewRay.focusPoint(solid, options), cell(...expected), title);
    }
  });
});

describe("ViewRay.pivotPoint", () => {
  test("lands inside the cell the pointer is aimed at, or along the ray past maxDistance", () => {
    const far = {
      maxDistance: 32,
      fallbackDistance: 24
    };
    const cases: [string, Point, THREE.Object3D | null, ViewFocusOptions, Point][] = [
      ["in a solid", [3.5, 10, 4.5], createBlock(3, 0, 4), {}, [3.5, 0.5, 4.5]],
      ["on the ground", [6.5, 10, 2.5], new THREE.Group(), {}, [6.5, 0.5, 2.5]],
      ["past maxDistance", [0.5, 200, 0.5], null, far, [0.5, 176.5, 0.5]]
    ];

    for (const [title, position, solid, options, expected] of cases) {
      assert.deepEqual(aim(position).pivotPoint(solid, options), cell(...expected), title);
    }
  });
});
