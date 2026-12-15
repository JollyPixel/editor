// Import Third-party Dependencies
import {
  vec3,
  type Vector3Like
} from "@jolly-pixel/math";

// Import Internal Dependencies
import type { TerrainChunk } from "../chunk/TerrainChunk.ts";
import { quadDiagonal } from "../grid/quadDiagonal.ts";
import type { TerrainReader } from "../Terrain.ts";
import { ChunkQuads } from "./ChunkQuads.ts";

export interface ChunkTrimesh {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

export function chunkTrimesh(
  terrain: TerrainReader,
  chunk: TerrainChunk,
  scale: Readonly<Vector3Like> = { x: 1, y: 1, z: 1 }
): ChunkTrimesh | null {
  const { resolution, holes } = chunk;
  const mirrored = scale.x * scale.y * scale.z < 0;
  const row = resolution + 1;
  const indices: number[] = [];
  for (let gridZ = 0; gridZ < resolution; gridZ++) {
    for (let gridX = 0; gridX < resolution; gridX++) {
      if (holes.isHole(gridX, gridZ)) {
        continue;
      }

      const c00 = gridZ * row + gridX;
      const c10 = c00 + 1;
      const c01 = c00 + row;
      const c11 = c01 + 1;
      const [a, b, c, d, e, f] = quadDiagonal(gridX, gridZ) === "main" ?
        [c00, c11, c10, c00, c01, c11] :
        [c00, c01, c10, c10, c01, c11];
      if (mirrored) {
        indices.push(a, c, b, d, f, e);
      }
      else {
        indices.push(a, b, c, d, e, f);
      }
    }
  }
  if (indices.length === 0) {
    return null;
  }

  const quads = new ChunkQuads(terrain, chunk);
  const origin = chunk.coord.originSample;
  const vertices = new Float32Array(row * row * 3);
  const corner = vec3.create();
  for (let gridZ = 0; gridZ <= resolution; gridZ++) {
    for (let gridX = 0; gridX <= resolution; gridX++) {
      quads.corner(corner, gridX, gridZ);
      const offset = (gridZ * row + gridX) * 3;
      vertices[offset] = (corner[0] - origin.x) * scale.x;
      vertices[offset + 1] = corner[1] * scale.y;
      vertices[offset + 2] = (corner[2] - origin.z) * scale.z;
    }
  }

  return { vertices, indices: Uint32Array.from(indices) };
}
