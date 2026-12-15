// Import Third-party Dependencies
import { clamp } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  type ChunkCoord
} from "../grid/ChunkCoord.ts";
import {
  ChunkGrid,
  TILE_SAMPLES,
  type ChunkTier
} from "../grid/ChunkGrid.ts";
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "../grid/overviewGrid.ts";
import { ChunkContents } from "./ChunkContents.ts";
import {
  HEIGHT_RANGE,
  HeightRange
} from "./HeightRange.ts";
import { HoleMask } from "./HoleMask.ts";
import { SplatMap } from "./SplatMap.ts";
import { TILE_SAMPLE_COUNT } from "../grid/TileCoord.ts";

// CONSTANTS
export const CHUNK_SAMPLE_COUNT = ChunkGrid.at(1).sampleCount;

export class TerrainChunk {
  readonly coord: ChunkCoord;
  readonly tier: ChunkTier;
  readonly resolution: number;
  readonly splat: SplatMap;
  readonly holes: HoleMask;

  #heights: Float32Array;
  #heightRange: HeightRange;

  constructor(
    { coord, grid, heights, splat, holes }: ChunkContents
  ) {
    this.coord = coord;
    this.tier = grid.tier;
    this.resolution = grid.resolution;
    this.splat = new SplatMap(splat);
    this.holes = holes === undefined ? HoleMask.empty(grid.tier) : new HoleMask(holes);
    this.#heights = heights.slice();
    this.#heightRange = HeightRange.measure(this.#heights);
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

  contents(): ChunkContents {
    return new ChunkContents(this.coord, {
      heights: this.copyHeights(),
      splat: this.splat.copy(),
      holes: this.holes.empty ? undefined : this.holes.copy()
    });
  }

  overviewSamples(): Float32Array {
    const samples = new Float32Array(OVERVIEW_SAMPLE_COUNT);
    for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
      for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
        samples[row * OVERVIEW_SAMPLES + column] = this.height(
          column * OVERVIEW_SPACING,
          row * OVERVIEW_SPACING
        );
      }
    }

    return samples;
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
    if (heights.length !== TILE_SAMPLE_COUNT || !HEIGHT_RANGE.holds(heights)) {
      throw new RangeError(
        `Tile ${tileX},${tileZ} of chunk ${this.coord.key} needs ${TILE_SAMPLE_COUNT} finite heights ` +
        `within ${HEIGHT_RANGE}.`
      );
    }

    for (let row = 0; row < TILE_SAMPLES; row++) {
      this.#heights.set(
        heights.subarray(row * TILE_SAMPLES, (row + 1) * TILE_SAMPLES),
        (tileZ * TILE_SAMPLES + row) * this.resolution + tileX * TILE_SAMPLES
      );
    }
    this.#heightRange = HeightRange.measure(this.#heights);
  }
}

function clampLocal(
  local: number
): number {
  return clamp(local, 0, CHUNK_SAMPLES - 1);
}
