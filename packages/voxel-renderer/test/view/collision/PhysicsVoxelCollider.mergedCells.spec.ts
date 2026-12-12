// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { makeBlockDef } from "../../helpers/blocks.ts";
import { writeChunkVoxel } from "../../helpers/voxelEntry.ts";
import {
  createCollision,
  makeChunk,
  makeCollider,
  measureSurface
} from "../../helpers/physicsCollider.ts";

describe("PhysicsVoxelCollider.rebuildChunk", () => {
  it("treats a filled merged cell as a cube beside its neighbour", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "slabBottom"),
      makeBlockDef(3, "slabTop")
    ]);
    const chunk = makeChunk([[0, 0, 0]]);
    writeChunkVoxel(chunk, [1, 0, 0], {
      blockId: 2,
      transform: 0,
      partner: { blockId: 3, transform: 0 }
    });

    collider.rebuildChunk("a", createCollision(chunk));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, 2);
    assert.equal(surface.area, 10);
  });

  it("keeps only the collidable half of a merged cell", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(2, "slabBottom"),
      makeBlockDef(3, "slabTop", { collidable: false })
    ]);
    const chunk = makeChunk([]);
    writeChunkVoxel(chunk, [0, 0, 0], {
      blockId: 2,
      transform: 0,
      partner: { blockId: 3, transform: 0 }
    });

    collider.rebuildChunk("a", createCollision(chunk));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.volume, 0.5);
    assert.deepEqual(surface.max, [1, 0.5, 1]);
  });

  it("replaces the previous body instead of accumulating one per rebuild", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);
    const chunk = makeChunk([[0, 0, 0]]);

    collider.rebuildChunk("a", createCollision(chunk));
    collider.rebuildChunk("a", createCollision(chunk));
    collider.rebuildChunk("a", createCollision(chunk));

    assert.equal(world.rigidBodies.length, 3);
    assert.equal(world.removedBodies.length, 2);
    assert.equal(world.liveBodies.length, 1);
  });
});
