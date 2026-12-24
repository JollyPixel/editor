// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { Slab } from "../../../src/document/blocks/shape/library/Slab.ts";
import { FACE } from "../../../src/document/geometry/faceDirection.ts";
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  makeCollider,
  measureSurface,
  type Cell,
  type CollisionScene,
  type SurfaceMeasure
} from "../../helpers/physicsCollider.ts";

// CONSTANTS
const kCube = 1;
const kGhostCube = 2;
const kSlabBottom = 3;
const kSlabTop = 4;
const kGhostSlabTop = 5;
const kRamp = 6;
const kGhostRamp = 7;
const kUnknown = 99;
const kFlipped = VoxelTransform.pack({ flipY: true });
const kBlocks = [
  makeBlockDef(kCube, "cube"),
  makeBlockDef(kGhostCube, "cube", { collidable: false }),
  makeBlockDef(kSlabBottom, "slabBottom"),
  makeBlockDef(kSlabTop, "slabTop"),
  makeBlockDef(kGhostSlabTop, "slabTop", { collidable: false }),
  makeBlockDef(kRamp, "ramp"),
  makeBlockDef(kGhostRamp, "ramp", { collidable: false })
];
const kBox = Array.from(
  { length: 4 * 2 * 3 },
  (_, index): Cell => [index % 4, (index >> 2) % 2, index >> 3]
);
const kOneCube: CollisionScene = { layers: [[[0, 0, 0]]] };

describe("PhysicsVoxelCollider.rebuildChunk", () => {
  it("creates no body where nothing collides", () => {
    const { rebuild } = makeCollider(kBlocks);
    const cases: Record<string, Cell[][]> = {
      "no chunk": [],
      "an empty chunk": [[]],
      "a block that is not collidable": [[[0, 0, 0, kGhostCube]]],
      "a block that is not registered": [[[0, 0, 0, kUnknown]]]
    };
    for (const [name, layers] of Object.entries(cases)) {
      assert.equal(rebuild("a", { layers }), undefined, name);
    }
  });

  it("attaches one welded surface without the faces solid blocks press together", () => {
    const { rebuild } = makeCollider(kBlocks);
    const cases: [name: string, CollisionScene, Partial<SurfaceMeasure>][] = [
      ["a cube", { layers: [[[2, 3, 1]]] }, {
        triangles: 12,
        vertices: 8,
        area: 6,
        volume: 1,
        min: [2, 3, 1],
        max: [3, 4, 2]
      }],
      ["a box of cubes", { layers: [kBox] }, { volume: 24, area: 52, triangles: 104 }],
      ["an L-shaped floor", {
        layers: [[[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [0, 0, 2]]]
      }, { volume: 5, vertices: 24 }],
      ["a cell filled in two layers", {
        layers: [[[0, 0, 0], [1, 0, 0]], [[1, 0, 0], [2, 0, 0]]]
      }, { volume: 3, area: 14 }],
      ["a cube under a layer that does not collide", {
        layers: [[[0, 0, 0, kGhostCube]], [[0, 0, 0]]]
      }, { volume: 1 }],
      ["a ramp and a cube apart", {
        layers: [[[0, 0, 0, kRamp], [1, 0, 0, kGhostRamp], [2, 0, 0]]]
      }, { volume: 1.5, min: [0, 0, 0], max: [3, 1, 1] }],
      ["a flipped slab", { layers: [[[0, 0, 0, kSlabBottom, kFlipped]]] }, {
        volume: 0.5,
        min: [0, 0.5, 0],
        max: [1, 1, 1]
      }],
      ["a cube half covered by a slab", {
        layers: [[[0, 0, 0], [1, 0, 0, kSlabBottom]]]
      }, { area: 9.5 }],
      ["a cube beside a filled merged cell", {
        layers: [[[0, 0, 0], [1, 0, 0, kSlabBottom, 0, kSlabTop]]]
      }, { volume: 2, area: 10 }],
      ["the collidable half of a merged cell", {
        layers: [[[0, 0, 0, kSlabBottom, 0, kGhostSlabTop]]]
      }, { volume: 0.5, max: [1, 0.5, 1] }],
      ["a cube of the next chunk", {
        layers: [[[3, 0, 0]]],
        neighbours: { [FACE.PosX]: [[0, 0, 0]] }
      }, { area: 5, max: [4, 1, 1] }],
      ["a forgotten neighbour", { layers: [[[3, 0, 0]]] }, { area: 6 }],
      ["a neighbour that does not collide", {
        layers: [[[0, 0, 0]]],
        neighbours: { [FACE.NegX]: [[3, 0, 0, kGhostCube]] }
      }, { area: 6 }],
      ["a slab of the chunk above", {
        layers: [[[0, 3, 0]]],
        neighbours: { [FACE.PosY]: [[0, 0, 0, kSlabBottom]] }
      }, { area: 5 }],
      ["a slab of the next chunk", {
        layers: [[[3, 0, 0]]],
        neighbours: { [FACE.PosX]: [[0, 0, 0, kSlabBottom]] }
      }, { area: 6 }]
    ];
    for (const [name, scene, expected] of cases) {
      const surface = measureSurface(rebuild("a", scene));
      assert.partialDeepStrictEqual(surface, { ...expected, welded: true }, name);
    }
  });

  it("keeps the surface outward for every rotation and mirror", () => {
    const { rebuild } = makeCollider(kBlocks);
    for (const blockId of [kRamp, kSlabBottom]) {
      for (let transform = 0; transform < 32; transform++) {
        const { volume, welded } = measureSurface(
          rebuild("a", { layers: [[[0, 0, 0, blockId, transform]]] })
        );
        assert.deepEqual([volume, welded], [0.5, true], `block ${blockId}, transform ${transform}`);
      }
    }
  });

  it("never carries cells over from a chunk of another size", () => {
    const { rebuild } = makeCollider(kBlocks);
    rebuild("a", { layers: [[[1, 0, 0]]], size: 8 });
    assert.equal(measureSurface(rebuild("b", kOneCube)).volume, 1);
  });

  it("refreshes cached shapes when a registered shape is replaced", () => {
    const { rebuild, shapeRegistry } = makeCollider(kBlocks);
    rebuild("a", kOneCube);
    shapeRegistry.register(new Slab("bottom", "cube"));
    assert.partialDeepStrictEqual(
      measureSurface(rebuild("a", kOneCube)),
      { volume: 0.5, max: [1, 0.5, 1] }
    );
  });
});

describe("PhysicsVoxelCollider placement", () => {
  const origin = { x: 16, y: 0, z: 4 };

  it("places a fixed body at the collision origin", () => {
    const body = makeCollider(kBlocks).rebuild("a", { ...kOneCube, origin });
    assert.equal(body?.desc.kind, "fixed");
    assert.deepEqual({ ...body?.desc.position }, origin);
  });

  it("moves, turns and scales the chunk with the map", () => {
    const rotation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.PI / 2
    );
    const placement = new THREE.Matrix4().compose(
      new THREE.Vector3(3, 1, -3),
      rotation,
      new THREE.Vector3(2, 2, 2)
    );
    const body = makeCollider(kBlocks, placement).rebuild("a", { ...kOneCube, origin });
    assert.ok(body?.desc.position && body.desc.rotation);
    const { position } = body.desc;
    assert.ok(new THREE.Vector3(11, 1, -35).distanceTo(position) < 1e-6);
    assert.ok(new THREE.Quaternion().copy(body.desc.rotation).angleTo(rotation) < 1e-6);
    assert.partialDeepStrictEqual(measureSurface(body), { max: [2, 2, 2], volume: 8 });
  });

  it("keeps the surface outward under a mirroring map", () => {
    const { rebuild } = makeCollider(kBlocks, new THREE.Matrix4().makeScale(-3, 1, 1));
    const { min, max, volume } = measureSurface(rebuild("a", { layers: [[[0, 0, 0, kRamp]]] }));
    assert.deepEqual([min[0], Math.abs(max[0]), volume], [-3, 0, 1.5]);
  });
});

describe("PhysicsVoxelCollider bodies", () => {
  it("keeps one body per chunk until it is removed or the collider disposed", () => {
    const { collider, rebuild, bodies } = makeCollider(kBlocks);

    function readRemovals(): number[] {
      return bodies.map(({ removed }) => removed);
    }

    rebuild("a", kOneCube);
    rebuild("a", kOneCube);
    rebuild("b", kOneCube);
    assert.deepEqual(readRemovals(), [1, 0, 0]);
    collider.removeChunk("a");
    collider.removeChunk("a");
    collider.removeChunk("unknown");
    assert.deepEqual(readRemovals(), [1, 1, 0]);
    rebuild("c", kOneCube);
    collider.dispose();
    collider.removeChunk("b");
    assert.deepEqual(readRemovals(), [1, 1, 1, 1]);
  });
});
