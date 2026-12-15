// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { TerrainCollider } from "#src/view/collision/TerrainCollider.ts";
import { fakePhysicsWorld } from "../../helpers/physicsWorld.ts";

function steps(
  length: number
): Terrain {
  const terrain = new Terrain();
  for (let x = 0; x < length; x++) {
    terrain.addChunk(new ChunkCoord(x, 0), { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(x) });
  }

  return terrain;
}

describe("TerrainCollider", () => {
  it("builds the chunks by the viewer at once, then the next ring one by one", () => {
    const { world, columns } = fakePhysicsWorld();
    const collider = new TerrainCollider({
      world,
      terrain: steps(12),
      placement: new THREE.Matrix4()
    });

    collider.follow(new ChunkCoord(4, 0));
    assert.deepEqual(columns(), [256, 192, 320, 128]);
    collider.follow(new ChunkCoord(4, 0));
    collider.follow(new ChunkCoord(4, 0));
    assert.deepEqual(columns(), [256, 192, 320, 128, 384]);

    collider.follow(new ChunkCoord(9, 0));
    assert.deepEqual(columns(), [384, 576, 512, 640, 448]);
    collider.dispose();
    assert.deepEqual(columns(), []);
  });

  it("places and scales the surface with the actor", () => {
    const { world, bodies } = fakePhysicsWorld();
    const placement = new THREE.Matrix4().compose(
      new THREE.Vector3(10, 5, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(2, 3, 2)
    );
    const collider = new TerrainCollider({
      world,
      terrain: steps(4),
      placement
    });

    collider.follow(new ChunkCoord(3, 0));
    const [{ desc, colliders: [{ shape }] }] = bodies;

    assert.deepEqual(desc.position, { x: 394, y: 5, z: 0 });
    assert.ok(shape.type === "trimesh");
    assert.deepEqual([...shape.vertices.subarray(3, 6)], [2, 9, 0]);
  });
});
