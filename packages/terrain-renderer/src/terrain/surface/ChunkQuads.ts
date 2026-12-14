// Import Third-party Dependencies
import {
  lerp,
  vec3,
  type Vec3
} from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  mergeRanges,
  type HeightRange
} from "../chunk/HeightRange.ts";
import type { TerrainChunk } from "../chunk/TerrainChunk.ts";
import {
  CHUNK_SAMPLES,
  ChunkCoord
} from "../grid/ChunkCoord.ts";
import { quadDiagonal } from "../grid/quadDiagonal.ts";
import { pointHeight } from "../sampling/pointHeight.ts";
import type { SampleBlock } from "../sampling/SampleBlock.ts";
import type { TerrainReader } from "../Terrain.ts";

export type Triangle = readonly [Vec3, Vec3, Vec3];

export class ChunkQuads {
  readonly chunk: TerrainChunk;

  #terrain: TerrainReader;
  #blocks: readonly SampleBlock[];
  #corners: readonly [Vec3, Vec3, Vec3, Vec3];
  #main: readonly Triangle[];
  #anti: readonly Triangle[];

  constructor(
    terrain: TerrainReader,
    chunk: TerrainChunk
  ) {
    const { x, z } = chunk.coord;
    this.chunk = chunk;
    this.#terrain = terrain;
    this.#blocks = [[0, 0], [1, 0], [0, 1], [1, 1]].map(
      ([dx, dz]) => terrain.sampleBlock(new ChunkCoord(x + dx, z + dz))
    );
    const c00 = vec3.create();
    const c10 = vec3.create();
    const c01 = vec3.create();
    const c11 = vec3.create();
    this.#corners = [c00, c10, c01, c11];
    this.#main = [[c00, c10, c11], [c00, c11, c01]];
    this.#anti = [[c00, c10, c01], [c10, c11, c01]];
  }

  get heightRange(): HeightRange {
    return mergeRanges(this.#blocks.map((block) => block.heightRange)) ?? this.chunk.heightRange;
  }

  triangles(
    gridX: number,
    gridZ: number
  ): readonly Triangle[] {
    const [c00, c10, c01, c11] = this.#corners;
    this.#place(c00, gridX, gridZ);
    this.#place(c10, gridX + 1, gridZ);
    this.#place(c01, gridX, gridZ + 1);
    this.#place(c11, gridX + 1, gridZ + 1);

    return quadDiagonal(gridX, gridZ) === "main" ? this.#main : this.#anti;
  }

  #place(
    corner: Vec3,
    gridX: number,
    gridZ: number
  ): void {
    const { tier } = this.chunk;
    const origin = this.chunk.coord.originSample;
    corner[0] = origin.x + gridX / tier;
    corner[2] = origin.z + gridZ / tier;
    if (tier === 1) {
      const block = (gridX < CHUNK_SAMPLES ? 0 : 1) + (gridZ < CHUNK_SAMPLES ? 0 : 2);
      corner[1] = this.#blocks[block].height(corner[0], corner[2]);
    }
    else {
      corner[1] = refinedCorner(this.#terrain, this.chunk, gridX, gridZ);
    }
  }
}

export function refinedCorner(
  terrain: TerrainReader,
  chunk: TerrainChunk,
  gridX: number,
  gridZ: number
): number {
  const { tier, resolution } = chunk;
  const origin = chunk.coord.originSample;
  if (gridX >= resolution || gridZ >= resolution) {
    return pointHeight(terrain, origin.x + gridX / tier, origin.z + gridZ / tier);
  }

  const west = gridX === 0 ? coarserTier(terrain, chunk, -1, 0) : null;
  if (west !== null && gridZ % (tier / west) !== 0) {
    const step = tier / west;
    const first = gridZ - gridZ % step;

    return lerp(
      refinedCorner(terrain, chunk, 0, first),
      refinedCorner(terrain, chunk, 0, first + step),
      (gridZ - first) / step
    );
  }

  const south = gridZ === 0 ? coarserTier(terrain, chunk, 0, -1) : null;
  if (south !== null && gridX % (tier / south) !== 0) {
    const step = tier / south;
    const first = gridX - gridX % step;

    return lerp(
      refinedCorner(terrain, chunk, first, 0),
      refinedCorner(terrain, chunk, first + step, 0),
      (gridX - first) / step
    );
  }

  return chunk.sample(gridX, gridZ);
}

function coarserTier(
  terrain: TerrainReader,
  chunk: TerrainChunk,
  dx: number,
  dz: number
): number | null {
  const coord = new ChunkCoord(chunk.coord.x + dx, chunk.coord.z + dz);
  const tier = terrain.chunk(coord)?.tier ?? (terrain.knows(coord) ? 1 : null);

  return tier !== null && tier < chunk.tier ? tier : null;
}
