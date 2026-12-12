// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelTransform } from "../../../src/document/geometry/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  type Cell,
  createCollision,
  makeChunk,
  makeCollider,
  measureSurface
} from "../../helpers/physicsCollider.ts";

describe("PhysicsVoxelCollider.rebuildChunk", () => {
  it("counts a cell filled in several layer chunks once", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision([
      makeChunk([[0, 0, 0], [1, 0, 0]]),
      makeChunk([[1, 0, 0], [2, 0, 0]])
    ]));

    assert.equal(world.rigidBodies.length, 1);
    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, 3);
    assert.equal(surface.area, 14);
  });

  it("lets a lower layer collide under a non-collidable block", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "cube", { collidable: false })
    ]);

    collider.rebuildChunk("a", createCollision([
      makeChunk([[0, 0, 0, 2]]),
      makeChunk([[0, 0, 0, 1]])
    ]));

    assert.equal(measureSurface(world.colliderCalls[0].desc).volume, 1);
  });

  it("hides the faces two solid blocks press together", () => {
    const cells: Cell[] = [];
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 2; y++) {
        for (let z = 0; z < 3; z++) {
          cells.push([x, y, z]);
        }
      }
    }
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision(makeChunk(cells)));

    assert.equal(world.colliderCalls.length, 1);
    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, 24);
    assert.equal(surface.area, 52);
    assert.equal(surface.triangles, 104);
    assert.ok(surface.welded);
  });

  it("shares the vertices of neighbouring floor cells", () => {
    const cells: Cell[] = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [0, 0, 2]];
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision(makeChunk(cells)));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, cells.length);
    assert.equal(surface.vertices, 24);
    assert.ok(surface.welded);
  });

  it("joins ramps and cubes into one trimesh", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "ramp"),
      makeBlockDef(2, "ramp", { collidable: false }),
      makeBlockDef(3, "cube")
    ]);

    collider.rebuildChunk(
      "a",
      createCollision(makeChunk([[0, 0, 0, 1], [1, 0, 0, 2], [2, 0, 0, 3]]))
    );

    assert.equal(world.colliderCalls.length, 1);
    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, 1.5);
    assert.deepEqual([surface.min[0], surface.max[0]], [0, 3]);
  });

  it("sizes a slab to its half block, flipped by its transform", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "slabBottom")]);
    const flipped = VoxelTransform.pack({ flipY: true });

    collider.rebuildChunk("a", createCollision(makeChunk([[0, 0, 0, 1, flipped]])));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.deepEqual([surface.min[1], surface.max[1]], [0.5, 1]);
    assert.equal(surface.volume, 0.5);
  });

  it("keeps the side of a cube that a slab only half covers", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "slabBottom")
    ]);

    collider.rebuildChunk("a", createCollision(makeChunk([[0, 0, 0, 1], [1, 0, 0, 2]])));

    assert.equal(measureSurface(world.colliderCalls[0].desc).area, 9.5);
  });
});
