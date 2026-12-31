// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  BodyDesc,
  ColliderDesc,
  PhysicsBody
} from "@jolly-pixel/physics";
import * as THREE from "three";

// Import Internal Dependencies
import {
  ChunkCoord,
  TerrainCollider
} from "#src/index.ts";
import {
  buildTerrain,
  type ChunkSpec
} from "../helpers/terrain.ts";

interface FakeBody {
  desc: BodyDesc;
  colliders: ColliderDesc[];
}

function colliderSetup(
  length: number,
  placement = new THREE.Matrix4()
) {
  const bodies = new Set<FakeBody>();
  const collider = new TerrainCollider({
    terrain: buildTerrain(...Array.from({ length }, (_, x): ChunkSpec => [x, 0, x])),
    placement,
    world: {
      createBody: (desc) => {
        const body: FakeBody = { desc, colliders: [] };
        bodies.add(body);

        return {
          attach: (shape: ColliderDesc) => body.colliders.push(shape),
          remove: () => bodies.delete(body)
        } as unknown as PhysicsBody;
      }
    }
  });

  return {
    collider,
    bodies,
    columns: () => Array.from(bodies, ({ desc }) => desc.position?.x)
  };
}

describe("TerrainCollider", () => {
  test("builds the chunks by the viewer at once, then the next ring one by one", () => {
    const { collider, columns } = colliderSetup(12);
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

  test("places and scales the surface with the actor", () => {
    const placement = new THREE.Matrix4().makeScale(2, 3, 2).setPosition(10, 5, 0);
    const { collider, bodies } = colliderSetup(4, placement);
    collider.follow(new ChunkCoord(3, 0));
    const [{ desc, colliders: [{ shape }] }] = bodies;

    assert.deepEqual(desc.position, { x: 394, y: 5, z: 0 });
    assert.ok(shape.type === "trimesh");
    assert.deepEqual([...shape.vertices.subarray(3, 6)], [2, 9, 0]);
  });
});
