// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  packVoxel,
  VoxelTemplate,
  VoxelTransform
} from "@jolly-pixel/voxel.renderer";
import * as THREE from "three";

// Import Internal Dependencies
import { Placement } from "../../../src/features/placement/Placement.ts";
import { TemplateSource } from "../../../src/features/placement/PlacementSource.ts";
import {
  PLACEMENT_MIRRORS,
  PLACEMENT_ROTATIONS
} from "../../../src/features/placement/placementTransforms.ts";
import {
  cell,
  packedCells
} from "../../helpers/voxels.ts";

// CONSTANTS
const kSource = new TemplateSource("slab");
const kTemplate = new VoxelTemplate({
  id: "slab",
  name: "Slab",
  positions: [
    0, 0, 0,
    3, 1, 0,
    1, 0, 1
  ],
  voxels: [packVoxel(1, 0), packVoxel(2, 0), packVoxel(3, 0)]
});

describe("Placement", () => {
  test("starts untransformed on a rounded cell", () => {
    const placement = Placement.at(kSource, { x: 3.6, y: 0.2, z: -1.5 });

    assert.deepEqual(placement.position, cell(4, 0, -1));
    assert.equal(placement.transform, VoxelTransform.Identity);
  });

  test("compares source, cell and transform", () => {
    const placement = Placement.at(kSource, cell(0, 0, 0));

    assert.equal(placement.equals(placement.movedTo({ x: 0.3, y: 0, z: 0 })), true);
    assert.equal(placement.equals(placement.turnedBy({ rotation: 4 })), true);
    for (const other of [
      placement.movedTo(cell(1, 0, 0)),
      placement.turnedBy({ rotation: 1 }),
      Placement.at(new TemplateSource("slab"), placement.position),
      null
    ]) {
      assert.equal(placement.equals(other), false);
    }
  });

  test("frames the turned template and finds the pivot back from the frame", () => {
    const placement = Placement.at(kSource, cell(10, 0, 0)).turnedBy({ rotation: 1 });
    const bounds = placement.boundsIn(kTemplate);

    assert.deepEqual(bounds.size, cell(2, 2, 4));
    assert.deepEqual(placement.positionFromMinCorner(kTemplate, bounds.min), placement.position);
  });

  test("mirrors an even-sized template in place", () => {
    const placement = Placement.at(kSource, cell(10, 4, -2));

    for (const options of [{ flipX: true }, { flipY: true }, { flipZ: true }]) {
      const mirrored = placement.mirroredIn(kTemplate, options);

      assert.deepEqual(mirrored.boundsIn(kTemplate), placement.boundsIn(kTemplate));
      assert.notDeepEqual(
        packedCells(kTemplate.placedVoxels(mirrored.position, mirrored.transform)),
        packedCells(kTemplate.placedVoxels(placement.position, placement.transform))
      );
    }
  });
});

describe("placementTransforms", () => {
  test("rotations turn voxels the way their arc sweeps, once per direction", () => {
    assert.deepEqual(PLACEMENT_ROTATIONS.map(({ turns }) => turns).sort(), [-1, 1]);

    for (const { title, transform, turns } of PLACEMENT_ROTATIONS) {
      const swept = new THREE.Vector3(2, 0, 1)
        .applyAxisAngle(THREE.Object3D.DEFAULT_UP, turns * Math.PI / 2)
        .round();
      const { x, y, z } = new VoxelTransform(transform).transformOffset(cell(2, 0, 1));

      assert.ok(swept.equals(cell(x, y, z)), title);
    }
  });

  test("mirrors flip voxels along their own axis only", () => {
    for (const { title, transform, axis } of PLACEMENT_MIRRORS) {
      const offset = cell(2, 3, 1);

      assert.deepEqual(
        new VoxelTransform(transform).transformOffset(offset),
        { ...offset, [axis]: -offset[axis] },
        title
      );
    }
  });
});
