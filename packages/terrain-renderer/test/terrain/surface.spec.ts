// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  HOLE_BYTES,
  raycastTerrain,
  surfaceHeight,
  Terrain,
  type TerrainChunk,
  type TerrainRay
} from "#src/index.ts";
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";
import { chunkTrimesh } from "#src/terrain/surface/chunkTrimesh.ts";
import {
  randomInteger,
  seededRandom,
  type Random
} from "../helpers/random.ts";
import {
  assertClose,
  chunkAt,
  buildHeights,
  hills,
  buildTerrain,
  type HeightAt
} from "../helpers/terrain.ts";

function refinedTerrain(
  height: HeightAt
): Terrain {
  const terrain = buildTerrain([0, 0]);
  terrain.addChunk(new ChunkCoord(1, 0), { heights: buildHeights(height, 128) });

  return terrain;
}

function gappedTerrain(
  random: Random
): Terrain {
  const terrain = new Terrain();
  for (const [x, z, resolution] of [[0, 0, 64], [1, 0, 128], [0, 1, 64], [2, 1, 64], [-1, -1, 64]]) {
    const amplitude = 4 + random() * 8;
    const frequency = 0.05 + random() * 0.2;
    const base = randomInteger(random, -10, 10);
    terrain.addChunk(new ChunkCoord(x, z), {
      heights: buildHeights((gridX, gridZ) => base + randomInteger(random, 0, 3) +
        amplitude * Math.sin((gridZ * resolution + gridX) * frequency), resolution)
    });
  }

  return terrain;
}

function triangles(
  terrain: Terrain,
  chunk: TerrainChunk,
  scale?: THREE.Vector3Like
): THREE.Triangle[] {
  const mesh = chunkTrimesh(terrain, chunk, scale);
  assert.ok(mesh);
  const { x, z } = chunk.coord.originSample;
  const corners = Array.from(mesh.indices, (vertex) => new THREE.Vector3()
    .fromArray(mesh.vertices, vertex * 3)
    .add({ x, y: 0, z }));

  return Array.from(
    { length: corners.length / 3 },
    (_, face) => new THREE.Triangle(...corners.slice(face * 3, face * 3 + 3))
  );
}

function rayAlong(
  origin: THREE.Vector3Like,
  x: number,
  y: number,
  z: number
): TerrainRay {
  return { origin, direction: new THREE.Vector3(x, y, z).normalize() };
}

function rayDown(
  x: number,
  z: number
): TerrainRay {
  return rayAlong({ x, y: 40, z }, 0, -1, 0);
}

function sampleRays(
  random: Random
): TerrainRay[] {
  function span(): number {
    return randomInteger(random, -32, 128) + random();
  }
  function sign(): number {
    return random() < 0.5 ? -1 : 1;
  }
  function border(): number {
    return randomInteger(random, -1, 3) * CHUNK_SAMPLES;
  }
  function spread(): number {
    return random() - 0.5;
  }

  return Array.from({ length: 6 }, () => [
    rayAlong({ x: span(), y: 30, z: span() }, spread(), -random(), spread()),
    rayAlong({ x: span(), y: 25, z: span() }, sign(), -random() * 0.3, 0),
    rayAlong({ x: span(), y: 25, z: span() }, 0, -random() * 0.3, sign()),
    rayDown(span(), span()),
    rayDown(border(), border()),
    rayAlong({ x: border(), y: 30, z: span() }, 0, -0.2, sign()),
    rayAlong({ x: border() + 0.5, y: 30, z: border() - 0.5 }, 1, -0.15, 1),
    rayAlong({ x: span(), y: 30, z: span() }, -random() - 0.1, -0.2, -random() - 0.1),
    rayAlong({ x: span(), y: -30, z: span() }, spread(), random(), spread()),
    rayAlong({ x: span(), y: 0, z: span() }, spread(), -random() * 0.2, spread())
  ]).flat();
}

describe("surfaceHeight", () => {
  test("passes through every sample and splits each quad along its diagonal", () => {
    const terrain = hills();
    for (const [x, z] of [[64, 0], [71, 30], [127, 50]]) {
      const [from, to] = quadDiagonal(x, z) === "main" ? [0, 1] : [1, 0];
      const middle = (terrain.sampleAt(x + from, z) + terrain.sampleAt(x + to, z + 1)) / 2;

      assert.equal(surfaceHeight(terrain, x, z), terrain.sampleAt(x, z));
      assertClose(surfaceHeight(terrain, x + 0.5, z + 0.5), middle);
    }
  });

  test("the last quad before empty ground repeats the chunk's outer samples", () => {
    const terrain = hills();

    assert.equal(surfaceHeight(terrain, 63.5, 84), terrain.sampleAt(63, 84));
    assert.equal(surfaceHeight(terrain, 64.5, 84), null);
  });

  test("a refined chunk follows its own samples, and a coarser neighbour's straight edge", () => {
    const terrain = refinedTerrain((x, z) => {
      if (x === 5 && z === 7) {
        return 4;
      }

      return x === 0 && z === 9 ? 6 : 0;
    });

    assert.equal(surfaceHeight(terrain, 66.5, 3.5), 4);
    assert.equal(surfaceHeight(terrain, 66.25, 3.5), 2);
    assert.equal(surfaceHeight(terrain, 64, 4.5), 0);

    const stacked = buildTerrain([0, 0]);
    const spike = buildHeights((x, z) => (x === 9 && z === 0 ? 6 : 0), 128);
    stacked.addChunk(new ChunkCoord(0, 1), { heights: spike });
    assert.equal(surfaceHeight(stacked, 4.5, 64), 0);
  });
});

describe("chunkTrimesh", () => {
  test("every triangle lies on the surface and faces up, mirrored or not", () => {
    const refined = refinedTerrain((x, z) => 3 * Math.sin(x * 1.9) * Math.cos(z * 1.4));
    for (const [terrain, resolution] of [[hills(), 64], [refined, 128]] as const) {
      const chunk = chunkAt(terrain, new ChunkCoord(1, 0));
      const faces = triangles(terrain, chunk);
      assert.equal(faces.length, resolution ** 2 * 2);
      for (const face of faces) {
        const { x, y, z } = face.getMidpoint(new THREE.Vector3());
        assertClose(surfaceHeight(terrain, x, z), y, 1e-3, `${x},${z}`);
      }
      const mirrored = triangles(terrain, chunk, { x: -2, y: 1, z: 1 });
      assert.ok([...faces, ...mirrored].every((face) => face.getNormal(new THREE.Vector3()).y > 0));
    }
  });

  test("hole quads are left open, and a chunk of holes has no mesh", () => {
    const terrain = new Terrain();
    const holes = new Uint8Array(HOLE_BYTES);
    holes[0] = 0b11;
    const punched = terrain.addChunk(new ChunkCoord(0, 0), { holes });
    const open = terrain.addChunk(new ChunkCoord(3, 0), { holes: new Uint8Array(HOLE_BYTES).fill(255) });

    assert.equal(chunkTrimesh(terrain, punched)?.indices.length, (64 * 64 - 2) * 6);
    assert.equal(chunkTrimesh(terrain, open), null);
  });
});

describe("raycastTerrain", () => {
  test("finds the nearest downward-facing triangle a brute-force search over every quad finds", () => {
    const random = seededRandom(1234);
    const terrain = gappedTerrain(random);
    const faces = [...terrain.chunks()].flatMap((chunk) => triangles(terrain, chunk));
    const hits: string[] = [];
    let misses = 0;
    for (const [index, ray] of sampleRays(random).entries()) {
      const maxDistance = index % 3 === 0 ? 40 + random() * 120 : Infinity;
      const line = new THREE.Ray();
      line.origin.copy(ray.origin);
      line.direction.copy(ray.direction);
      const points = faces.map(({ a, b, c }) => line.intersectTriangle(a, b, c, true, new THREE.Vector3()));
      const expected = points.reduce(
        (nearest, point) => Math.min(nearest, point?.distanceTo(line.origin) ?? Infinity),
        Infinity
      );
      const hit = raycastTerrain(terrain, ray, { maxDistance });
      if (expected === Infinity || expected > maxDistance) {
        assert.equal(hit, null, `ray ${index} should miss`);
        misses++;
        continue;
      }
      assertClose(hit?.distance, expected, 1e-6, `ray ${index}`);
      hits.push(hit ? ChunkCoord.containing(hit.point.x, hit.point.z).key : "");
    }
    const refinedHits = hits.filter((key) => key === "1,0").length;
    assert.ok(hits.length > 10 && refinedHits > 3 && misses > 5, `${hits.length}, ${refinedHits}, ${misses}`);
  });

  test("a ray running along the terrain's open edge hits that edge", () => {
    const terrain = buildTerrain([0, 0, (x, z) => 5 * Math.sin((z * 64 + x) * 0.37) + (z * 64 + x) % 7]);
    const hit = raycastTerrain(terrain, rayAlong({ x: CHUNK_SAMPLES, y: 20, z: 72.193 }, 0, -0.2, -1));
    const beside = rayAlong({ x: CHUNK_SAMPLES - 1e-6, y: 20, z: 72.193 }, 0, -0.2, -1);
    const inside = raycastTerrain(terrain, beside);

    assert.ok(hit && inside);
    assert.equal(hit.point.x, CHUNK_SAMPLES);
    assertClose(hit.distance, inside.distance, 1e-4);
  });

  test("the normal is the hit triangle's, pointing up", () => {
    const terrain = buildTerrain([0, 0, (x) => x * 0.5]);
    const hit = raycastTerrain(terrain, rayDown(20.3, 30.6));
    assert.ok(hit);
    assert.equal(raycastTerrain(terrain, rayDown(20.3, 30.6), { maxDistance: 29 }), null);
    assert.equal(raycastTerrain(terrain, rayAlong({ x: 20.3, y: 5, z: 30.6 }, 0, -1, 0)), null);

    assertClose(hit.point.y, 10.15);
    assertClose(hit.normal.x, -0.5 / Math.hypot(0.5, 1));
    assertClose(hit.normal.y, 1 / Math.hypot(0.5, 1));
    assertClose(hit.normal.z, 0);
  });

  test("the nearest chunk hit wins, whatever the order the chunks were added in", () => {
    const terrain = buildTerrain([1, 0, 0], [2, 0, -5], [0, 0, 8]);
    const hit = raycastTerrain(terrain, rayAlong({ x: 0, y: 10, z: 32 }, 1, -0.1, 0));

    assertClose(hit?.point.x, 20);
  });

  test("the last quad of a chunk climbs to its taller neighbour's edge", () => {
    const terrain = buildTerrain([0, 0, 0], [1, 0, 10]);
    const hit = raycastTerrain(terrain, rayAlong({ x: 40, y: 9.5, z: 20.5 }, 1, -0.01, 0));

    assert.ok(hit && hit.point.x > CHUNK_SAMPLES - 1 && hit.point.x < CHUNK_SAMPLES);
    assertClose(surfaceHeight(terrain, hit.point.x, 20.5), hit.point.y);
  });

  test("a ray passes through a hole quad unless it asks to hit the heights kept under it", () => {
    const terrain = new Terrain();
    const holes = new Uint8Array(HOLE_BYTES);
    const quad = 10 * CHUNK_SAMPLES + 10;
    holes[quad >> 3] = 1 << (quad & 7);
    terrain.addChunk(new ChunkCoord(0, 0), { heights: buildHeights(3), holes });

    assert.equal(raycastTerrain(terrain, rayDown(10.5, 10.5)), null);
    assert.equal(raycastTerrain(terrain, rayDown(10.5, 10.5), { hitHoles: true })?.point.y, 3);
    assert.equal(raycastTerrain(terrain, rayDown(11.5, 10.5))?.point.y, 3);
  });
});
