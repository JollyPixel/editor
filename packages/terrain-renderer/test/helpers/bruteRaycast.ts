// Import Third-party Dependencies
import {
  vec3,
  type Vec3
} from "@jolly-pixel/math";

// Import Internal Dependencies
import { CHUNK_SAMPLES } from "#src/terrain/grid/ChunkCoord.ts";
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";
import type { TerrainReader } from "#src/terrain/Terrain.ts";
import type { TerrainRay } from "#src/terrain/surface/raycast.ts";

// CONSTANTS
const kVertices = CHUNK_SAMPLES + 1;

type Triangle = readonly [Vec3, Vec3, Vec3];

export function bruteRaycastDistance(
  terrain: TerrainReader,
  ray: TerrainRay,
  maxDistance = Infinity
): number | null {
  const origin = vec3.load(vec3.create(), ray.origin);
  const direction = vec3.load(vec3.create(), ray.direction);
  let nearest: number | null = null;
  for (const chunk of terrain.chunks()) {
    for (const triangle of chunkTriangles(terrain, chunk.coord.originSample)) {
      const distance = downwardHit(origin, direction, triangle);
      if (distance !== null && distance <= maxDistance && (nearest === null || distance < nearest)) {
        nearest = distance;
      }
    }
  }

  return nearest;
}

function* chunkTriangles(
  terrain: TerrainReader,
  origin: { x: number; z: number; }
): IterableIterator<Triangle> {
  const heights = new Float64Array(kVertices * kVertices);
  for (let localZ = 0; localZ < kVertices; localZ++) {
    for (let localX = 0; localX < kVertices; localX++) {
      heights[localZ * kVertices + localX] = terrain.sampleAt(origin.x + localX, origin.z + localZ);
    }
  }
  function vertex(
    localX: number,
    localZ: number
  ): Vec3 {
    return vec3.create(origin.x + localX, heights[localZ * kVertices + localX], origin.z + localZ);
  }

  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      const c00 = vertex(localX, localZ);
      const c10 = vertex(localX + 1, localZ);
      const c01 = vertex(localX, localZ + 1);
      const c11 = vertex(localX + 1, localZ + 1);
      if (quadDiagonal(origin.x + localX, origin.z + localZ) === "main") {
        yield [c00, c10, c11];
        yield [c00, c11, c01];
      }
      else {
        yield [c00, c10, c01];
        yield [c10, c11, c01];
      }
    }
  }
}

function downwardHit(
  origin: Vec3,
  direction: Vec3,
  [a, b, c]: Triangle
): number | null {
  const normal = vec3.cross(vec3.create(), difference(c, a), difference(b, a));
  const facing = vec3.dot(direction, normal) * Math.sign(normal[1]);
  if (facing >= 0) {
    return null;
  }

  const distance = vec3.dot(difference(a, origin), normal) / vec3.dot(direction, normal);
  if (distance < 0) {
    return null;
  }

  const point = vec3.add(vec3.create(), origin, vec3.scale(vec3.create(), direction, distance));
  const sides = [[a, b], [b, c], [c, a]].map(([from, to]) => {
    const edge = difference(to, from);
    const toPoint = difference(point, from);

    return vec3.dot(vec3.cross(vec3.create(), edge, toPoint), normal);
  });
  const inside = sides.every((side) => side >= -1e-9) || sides.every((side) => side <= 1e-9);

  return inside ? distance : null;
}

function difference(
  to: Readonly<Vec3>,
  from: Readonly<Vec3>
): Vec3 {
  return vec3.subtract(vec3.create(), to, from);
}
