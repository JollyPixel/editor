// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FACE } from "../../../src/document/geometry/faceDirection.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  createCollision,
  makeChunk,
  makeCollider,
  measureSurface
} from "../../helpers/physicsCollider.ts";

describe("PhysicsVoxelCollider.rebuildChunk", () => {
  it("hides a face pressed against a solid block of the next chunk", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision(
      makeChunk([[3, 0, 0]]),
      { x: 0, y: 0, z: 0 },
      { [FACE.PosX]: [makeChunk([[0, 0, 0]], 4, [1, 0, 0])] }
    ));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.area, 5);
    assert.equal(surface.max[0], 4);
  });

  it("forgets the neighbours of a previously built chunk", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);
    const chunk = makeChunk([[3, 0, 0]]);

    collider.rebuildChunk("a", createCollision(
      chunk,
      { x: 0, y: 0, z: 0 },
      { [FACE.PosX]: [makeChunk([[0, 0, 0]], 4, [1, 0, 0])] }
    ));
    collider.rebuildChunk("a", createCollision(chunk));

    assert.equal(measureSurface(world.colliderCalls[1].desc).area, 6);
  });

  it("keeps the face when the next chunk's block is not collidable", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "cube", { collidable: false })
    ]);

    collider.rebuildChunk("a", createCollision(
      makeChunk([[0, 0, 0]]),
      { x: 0, y: 0, z: 0 },
      { [FACE.NegX]: [makeChunk([[3, 0, 0, 2]], 4, [-1, 0, 0])] }
    ));

    assert.equal(measureSurface(world.colliderCalls[0].desc).area, 6);
  });

  it("hides the top face under a slab of the chunk above", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "slabBottom")
    ]);

    collider.rebuildChunk("a", createCollision(
      makeChunk([[0, 3, 0]]),
      { x: 0, y: 0, z: 0 },
      { [FACE.PosY]: [makeChunk([[0, 0, 0, 2]], 4, [0, 1, 0])] }
    ));

    assert.equal(measureSurface(world.colliderCalls[0].desc).area, 5);
  });

  it("keeps the face when the next chunk's block only half covers it", () => {
    const { collider, world } = makeCollider([
      makeBlockDef(1, "cube"),
      makeBlockDef(2, "slabBottom")
    ]);

    collider.rebuildChunk("a", createCollision(
      makeChunk([[3, 0, 0]]),
      { x: 0, y: 0, z: 0 },
      { [FACE.PosX]: [makeChunk([[0, 0, 0, 2]], 4, [1, 0, 0])] }
    ));

    assert.equal(measureSurface(world.colliderCalls[0].desc).area, 6);
  });
});
