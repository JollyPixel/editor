// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { BlockDefinition } from "../../../src/document/blocks/index.ts";
import { Slab } from "../../../src/document/blocks/shape/library/Slab.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import {
  type Cell,
  createCollision,
  makeChunk,
  makeCollider,
  measureSurface
} from "../../helpers/physicsCollider.ts";

describe("PhysicsVoxelCollider.rebuildChunk", () => {
  const kEmptyCases: [string, BlockDefinition[], Cell[][]][] = [
    ["no chunk", [makeBlockDef(1, "cube")], []],
    ["an empty chunk", [], [[]]],
    [
      "a chunk whose only block is not collidable",
      [makeBlockDef(1, "cube", { collidable: false })],
      [[[0, 0, 0]]]
    ],
    ["a chunk whose block is not registered", [], [[[0, 0, 0, 99]]]]
  ];

  for (const [name, blocks, chunks] of kEmptyCases) {
    it(`creates no body for ${name}`, () => {
      const { collider, world } = makeCollider(blocks);

      collider.rebuildChunk(
        "a",
        createCollision(chunks.map((cells) => makeChunk(cells)))
      );

      assert.equal(world.rigidBodies.length, 0);
    });
  }

  it("attaches one welded trimesh enclosing the cube", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision(makeChunk([[2, 3, 1]])));

    assert.equal(world.rigidBodies.length, 1);
    assert.equal(world.colliderCalls.length, 1);
    assert.equal(world.colliderCalls[0].parent, world.rigidBodies[0]);
    assert.deepEqual(measureSurface(world.colliderCalls[0].desc), {
      triangles: 12,
      vertices: 8,
      area: 6,
      volume: 1,
      min: [2, 3, 1],
      max: [3, 4, 2],
      welded: true
    });
  });

  it("refreshes cached shapes when a registered shape is replaced", () => {
    const { collider, world, shapeRegistry } = makeCollider([makeBlockDef(1, "cube")]);
    const chunk = makeChunk([[0, 0, 0]]);
    collider.rebuildChunk("a", createCollision(chunk));
    shapeRegistry.register(new Slab("bottom", "cube"));
    collider.rebuildChunk("a", createCollision(chunk));

    const colliderCall = world.colliderCalls.at(-1);
    assert.ok(colliderCall);
    const surface = measureSurface(colliderCall.desc);
    assert.equal(surface.volume, 0.5);
    assert.deepEqual(surface.max, [1, 0.5, 1]);
  });

  for (const shapeId of ["ramp", "slabBottom"] as const) {
    it(`keeps the ${shapeId} surface outward for every rotation and mirror`, () => {
      const { collider, world } = makeCollider([makeBlockDef(1, shapeId)]);
      for (let transform = 0; transform < 32; transform++) {
        collider.rebuildChunk("a", createCollision(makeChunk([[0, 0, 0, 1, transform]])));

        const colliderCall = world.colliderCalls.at(-1);
        assert.ok(colliderCall);
        const surface = measureSurface(colliderCall.desc);
        assert.equal(surface.volume, 0.5, `transform ${transform}`);
        assert.ok(surface.welded, `transform ${transform}`);
      }
    });
  }

  it("never carries cells over from a previously built chunk", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk("a", createCollision(makeChunk([[1, 0, 0]], 8)));
    collider.rebuildChunk("b", createCollision(makeChunk([[0, 0, 0]])));

    assert.equal(world.colliderCalls.length, 2);
    assert.equal(measureSurface(world.colliderCalls[1].desc).volume, 1);
  });

  it("places a fixed body at the collision origin", () => {
    const { collider, world } = makeCollider([makeBlockDef(1, "cube")]);

    collider.rebuildChunk(
      "a",
      createCollision(makeChunk([[0, 0, 0]], 4, [2, 0, 1]), { x: 16, y: 0, z: 4 })
    );

    assert.equal(world.rigidBodies.length, 1);
    assert.equal(world.rigidBodies[0].kind, "fixed");
    assert.deepEqual(world.rigidBodies[0].position, { x: 16, y: 0, z: 4 });
  });

  it("moves, turns and scales the chunk with the map placement", () => {
    const rotation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.PI / 2
    );
    const placement = new THREE.Matrix4().compose(
      new THREE.Vector3(3, 1, -3),
      rotation,
      new THREE.Vector3(2, 2, 2)
    );
    const { collider, world } = makeCollider(
      [makeBlockDef(1, "cube")],
      placement
    );

    collider.rebuildChunk(
      "a",
      createCollision(makeChunk([[0, 0, 0]]), { x: 16, y: 0, z: 4 })
    );

    const [body] = world.rigidBodies;
    assert.deepEqual(
      Object.values(body.position).map((value) => Math.round(value * 1e6) / 1e6),
      [11, 1, -35]
    );
    assert.ok(
      new THREE.Quaternion().copy(body.rotation).angleTo(rotation) < 1e-6
    );
    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.deepEqual(surface.max, [2, 2, 2]);
    assert.equal(surface.volume, 8);
  });

  it("keeps the surface outward under a mirroring placement", () => {
    const { collider, world } = makeCollider(
      [makeBlockDef(1, "ramp")],
      new THREE.Matrix4().makeScale(-3, 1, 1)
    );

    collider.rebuildChunk("a", createCollision(makeChunk([[0, 0, 0]])));

    const surface = measureSurface(world.colliderCalls[0].desc);
    assert.equal(surface.min[0], -3);
    assert.equal(Math.abs(surface.max[0]), 0);
    assert.equal(surface.volume, 1.5);
  });
});
