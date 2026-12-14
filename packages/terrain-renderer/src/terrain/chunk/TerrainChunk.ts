// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  type ChunkCoord
} from "../grid/ChunkCoord.ts";
import {
  CHUNK_TIERS,
  chunkResolution,
  chunkSampleCount,
  tierOfSampleCount,
  type ChunkTier
} from "../grid/chunkTier.ts";
import {
  measureRange,
  type HeightRange
} from "./HeightRange.ts";
import { HoleMask } from "./HoleMask.ts";
import { SplatMap } from "./SplatMap.ts";
import {
  TILE_SAMPLE_COUNT,
  TILE_SAMPLES
} from "../grid/TileCoord.ts";

// CONSTANTS
export const HEIGHT_RANGE = {
  min: -4096,
  max: 4096
} as const;
export const CHUNK_SAMPLE_COUNT = chunkSampleCount(1);

export function isValidHeight(
  height: number
): boolean {
  return Number.isFinite(height) &&
    height >= HEIGHT_RANGE.min &&
    height <= HEIGHT_RANGE.max;
}

export class TerrainChunk {
  readonly coord: ChunkCoord;
  readonly tier: ChunkTier;
  readonly resolution: number;
  readonly splat: SplatMap;
  readonly holes: HoleMask;

  #heights: Float32Array;
  #heightRange: HeightRange;

  constructor(
    coord: ChunkCoord,
    heights: Float32Array = new Float32Array(CHUNK_SAMPLE_COUNT),
    splat: SplatMap = new SplatMap(),
    holes?: HoleMask
  ) {
    const tier = tierOfSampleCount(heights.length);
    if (tier === null || !heights.every(isValidHeight)) {
      throw new RangeError(
        `Chunk ${coord.key} needs ${CHUNK_TIERS.map(chunkSampleCount).join(", ")} finite heights within ` +
        `[${HEIGHT_RANGE.min}, ${HEIGHT_RANGE.max}].`
      );
    }
    if (holes !== undefined && holes.tier !== tier) {
      throw new RangeError(`Chunk ${coord.key} is at x${tier}, its hole mask at x${holes.tier}.`);
    }

    this.coord = coord;
    this.tier = tier;
    this.resolution = chunkResolution(tier);
    this.splat = splat;
    this.holes = holes ?? HoleMask.empty(tier);
    this.#heights = heights.slice();
    this.#heightRange = measureRange(this.#heights);
  }

  get heightRange(): HeightRange {
    return this.#heightRange;
  }

  height(
    localX: number,
    localZ: number
  ): number {
    return this.sample(localX * this.tier, localZ * this.tier);
  }

  sample(
    gridX: number,
    gridZ: number
  ): number {
    return this.#heights[gridZ * this.resolution + gridX];
  }

  holeAt(
    localX: number,
    localZ: number
  ): boolean {
    const { tier } = this;

    return this.holes.anyHole(localX * tier, localZ * tier, tier);
  }

  nearestHeight(
    sampleX: number,
    sampleZ: number
  ): number {
    const origin = this.coord.originSample;

    return this.height(
      clampLocal(sampleX - origin.x),
      clampLocal(sampleZ - origin.z)
    );
  }

  squaredDistanceTo(
    sampleX: number,
    sampleZ: number
  ): number {
    const origin = this.coord.originSample;
    const dx = sampleX - origin.x - clampLocal(sampleX - origin.x);
    const dz = sampleZ - origin.z - clampLocal(sampleZ - origin.z);

    return dx * dx + dz * dz;
  }

  copyHeights(): Float32Array {
    return this.#heights.slice();
  }

  tileHeights(
    tileX: number,
    tileZ: number
  ): Float32Array {
    const heights = new Float32Array(TILE_SAMPLE_COUNT);
    for (let row = 0; row < TILE_SAMPLES; row++) {
      const start = (tileZ * TILE_SAMPLES + row) * this.resolution + tileX * TILE_SAMPLES;
      heights.set(this.#heights.subarray(start, start + TILE_SAMPLES), row * TILE_SAMPLES);
    }

    return heights;
  }

  writeTile(
    tileX: number,
    tileZ: number,
    heights: Float32Array
  ): void {
    if (heights.length !== TILE_SAMPLE_COUNT || !heights.every(isValidHeight)) {
      throw new RangeError(
        `Tile ${tileX},${tileZ} of chunk ${this.coord.key} needs ${TILE_SAMPLE_COUNT} finite heights ` +
        `within [${HEIGHT_RANGE.min}, ${HEIGHT_RANGE.max}].`
      );
    }

    for (let row = 0; row < TILE_SAMPLES; row++) {
      this.#heights.set(
        heights.subarray(row * TILE_SAMPLES, (row + 1) * TILE_SAMPLES),
        (tileZ * TILE_SAMPLES + row) * this.resolution + tileX * TILE_SAMPLES
      );
    }
    this.#heightRange = measureRange(this.#heights);
  }
}

function clampLocal(
  local: number
): number {
  return clamp(local, 0, CHUNK_SAMPLES - 1);
}
