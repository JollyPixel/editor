// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import {
  chunkTrimesh,
  type ChunkTrimesh
} from "#src/terrain/surface/chunkTrimesh.ts";
import { surfaceHeight } from "#src/terrain/surface/surfaceHeight.ts";
import { HOLE_BYTES } from "#src/terrain/chunk/HoleMask.ts";
import { hills } from "../../helpers/hills.ts";

function trimesh(
  terrain: Terrain,
  coord: ChunkCoord,
  scale?: THREE.Vector3Like
): ChunkTrimesh | null {
  const chunk = terrain.chunk(coord);
  assert.ok(chunk);

  return chunkTrimesh(terrain, chunk, scale);
}

function triangles(
  { vertices, indices }: ChunkTrimesh
): THREE.Triangle[] {
  const listed: THREE.Triangle[] = [];
  for (let index = 0; index < indices.length; index += 3) {
    const [a, b, c] = Array.from(
      indices.subarray(index, index + 3),
      (vertex) => new THREE.Vector3().fromArray(vertices, vertex * 3)
    );
    listed.push(new THREE.Triangle(a, b, c));
  }

  return listed;
}

describe("chunkTrimesh", () => {
  test("every triangle lies on the surface and faces up", () => {
    const terrain = hills();
    const coord = new ChunkCoord(1, 0);
    const mesh = trimesh(terrain, coord);
    assert.ok(mesh);
    const faces = triangles(mesh);
    const middle = new THREE.Vector3();

    assert.equal(faces.length, 64 * 64 * 2);
    for (const face of faces) {
      face.getMidpoint(middle);
      const height = surfaceHeight(terrain, middle.x + 64, middle.z);
      assert.ok(height !== null && height !== undefined && Math.abs(middle.y - height) < 1e-3);
      assert.ok(face.getNormal(new THREE.Vector3()).y > 0);
    }
  });

  test("a mirrored terrain still faces up", () => {
    const mesh = trimesh(hills(), new ChunkCoord(0, 0), { x: -2, y: 1, z: 1 });
    assert.ok(mesh);

    assert.ok(triangles(mesh).every((face) => face.getNormal(new THREE.Vector3()).y > 0));
  });

  test("hole quads are left open, and a chunk of holes has no mesh", () => {
    const punched = new Uint8Array(HOLE_BYTES);
    punched[0] = 0b11;
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    const other = new ChunkCoord(3, 0);
    const heights = new Float32Array(64 * 64);
    terrain.addChunk(coord, { heights, holes: punched });
    terrain.addChunk(other, { heights, holes: new Uint8Array(HOLE_BYTES).fill(255) });

    assert.equal(trimesh(terrain, coord)?.indices.length, (64 * 64 - 2) * 6);
    assert.equal(trimesh(terrain, other), null);
  });
});
