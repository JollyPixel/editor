// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  floorVoxelPosition,
  type VoxelCoord
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BrushAimResolver,
  type BrushAim
} from "../../../../src/features/painting/interaction/BrushAimResolver.ts";
import { CellFace } from "../../../../src/features/painting/model/CellFace.ts";
import { cell } from "../../../helpers/voxels.ts";

// CONSTANTS
const kPointer = new THREE.Vector2(0, 0);
const kOrigin = cell(0, 0, 0);

interface AimScene {
  eye: THREE.Vector3Tuple;
  target: THREE.Vector3Tuple;
  blocks?: VoxelCoord[];
  ramp?: boolean;
  skyRadius?: number;
}

function createRamp(): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([
      0, 0, 1, 0, 0, 0, 1, 0, 0,
      0, 0, 1, 1, 0, 0, 1, 0, 1,
      0, 0, 0, 0, 1, 1, 1, 1, 1,
      0, 0, 0, 1, 1, 1, 1, 0, 0
    ], 3)
  );

  return new THREE.Mesh(geometry);
}

function setup(
  scene: AimScene
) {
  const solid = new THREE.Group();
  for (const { x, y, z } of scene.blocks ?? []) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    solid.add(mesh);
  }
  if (scene.ramp) {
    solid.add(createRamp());
  }
  solid.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(...scene.eye);
  camera.lookAt(...scene.target);
  camera.updateMatrixWorld(true);

  return {
    solid,
    resolver: new BrushAimResolver({
      camera,
      solid,
      groundPlaneSize: 64,
      maxDistance: 32,
      skyRadius: scene.skyRadius
    })
  };
}

describe("BrushAimResolver.aimAtHeight", () => {
  const cases: [string, AimScene, number, VoxelCoord | null][] = [
    [
      "reads the cell the ray crosses on the height row",
      { eye: [0.5, 10, 0.5], target: [0.5, 0, 0.5] },
      3,
      cell(0, 3, 0)
    ],
    [
      "reads the height row whatever surface stands in the way",
      { eye: [0.5, 2.2, -3], target: [0.5, 0.85, 0], blocks: [kOrigin] },
      0,
      kOrigin
    ],
    [
      "reports nothing beyond the brush reach",
      { eye: [0.5, 100, 0.5], target: [0.5, 0, 0.5] },
      0,
      null
    ],
    [
      "reports nothing when the ray never meets the height row",
      { eye: [0.5, 10, 0.5], target: [20, 10, 0.5] },
      0,
      null
    ]
  ];

  for (const [title, scene, height, expected] of cases) {
    test(title, () => {
      assert.deepEqual(setup(scene).resolver.aimAtHeight(kPointer, height), expected);
    });
  }
});

describe("BrushAimResolver.resolvePlacement", () => {
  test("places a complementary ramp below the flat underside", () => {
    const { resolver } = setup({
      eye: [0.5, -2, 1.5],
      target: [0.5, 0, 0.5],
      ramp: true
    });

    const aim = resolver.resolvePlacement(kPointer, () => true);
    assert.deepEqual(aim?.remove, kOrigin);
    assert.deepEqual(aim?.place, cell(0, -1, 0));
  });

  test("merges only complementary paint on the same cached slope hit", () => {
    const { resolver } = setup({
      eye: [0.5, 4, 0.2],
      target: [0.5, 0.55, 0.55],
      ramp: true
    });

    assert.deepEqual(resolver.resolvePlacement(kPointer, () => true)?.place, kOrigin);
    assert.deepEqual(resolver.resolvePlacement(kPointer, () => false)?.place, cell(0, 1, 0));
  });
});

describe("BrushAimResolver.resolve", () => {
  const cases: [string, AimScene, BrushAim | null][] = [
    [
      "places against the box face the ray enters",
      { eye: [0.5, 0.5, -4], target: [0.5, 0.5, 0], blocks: [kOrigin] },
      {
        place: cell(0, 0, -1),
        remove: kOrigin,
        face: CellFace.NegZ,
        probe: kOrigin
      }
    ],
    [
      "places in front of a ramp slope instead of above it",
      { eye: [0.5, 0.5, -3], target: [0.5, 0.15, 0.15], ramp: true },
      {
        place: cell(0, 0, -1),
        remove: kOrigin,
        face: CellFace.NegZ,
        probe: kOrigin
      }
    ],
    [
      "places above a ramp slope aimed at from overhead",
      { eye: [0.5, 4, 0.2], target: [0.5, 0.55, 0.55], ramp: true },
      {
        place: cell(0, 1, 0),
        remove: kOrigin,
        face: CellFace.PosY,
        probe: kOrigin
      }
    ],
    [
      "places on the ground where the ray lands, below the sky shell",
      { eye: [2.5, 5, 2.5], target: [2.5, 0, 2.5], skyRadius: 10 },
      {
        place: cell(2, 0, 2),
        remove: cell(2, 0, 2),
        face: CellFace.NegY,
        probe: null
      }
    ],
    [
      "catches on the sky shell a ray the ground plane never meets",
      { eye: [0.5, 4.5, 0.5], target: [0.5, 20, 0.5], skyRadius: 10 },
      {
        place: cell(0, 14, 0),
        remove: cell(0, 14, 0),
        face: null,
        probe: null
      }
    ],
    [
      "catches on the sky shell a ground hit that lies out of reach",
      { eye: [0.5, 40.5, 0.5], target: [0.5, 0, 0.5], skyRadius: 10 },
      {
        place: cell(0, 30, 0),
        remove: cell(0, 30, 0),
        face: null,
        probe: null
      }
    ],
    [
      "never reaches further than the brush, whatever the sky radius",
      { eye: [0.5, 4.5, 0.5], target: [0.5, 20, 0.5], skyRadius: 50 },
      {
        place: cell(0, 36, 0),
        remove: cell(0, 36, 0),
        face: null,
        probe: null
      }
    ],
    [
      "leaves the sky alone while the shell is disabled",
      { eye: [0.5, 4.5, 0.5], target: [0.5, 20, 0.5], skyRadius: 0 },
      null
    ]
  ];

  for (const [title, scene, expected] of cases) {
    test(title, () => {
      const aim = setup(scene).resolver.resolve(kPointer);

      assert.deepEqual(
        aim && { ...aim, probe: aim.probe && floorVoxelPosition(aim.probe) },
        expected
      );
    });
  }

  test("holds its aim while pointer and camera stay still, until invalidated", () => {
    const { resolver, solid } = setup({
      eye: [0.5, 10, 0.5],
      target: [0.5, 0, 0.5],
      blocks: [kOrigin, cell(0, 1, 0)]
    });

    const held = resolver.resolve(kPointer);
    solid.remove(solid.children[1]);
    assert.equal(resolver.resolve(kPointer), held);

    resolver.invalidate();
    assert.deepEqual(resolver.resolve(kPointer)?.remove, kOrigin);
  });
});
