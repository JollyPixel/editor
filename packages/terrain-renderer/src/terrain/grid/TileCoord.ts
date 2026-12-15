// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  type ChunkKey,
  type SamplePoint
} from "./ChunkCoord.ts";
import {
  ChunkGrid,
  TILE_SAMPLES,
  type ChunkTier
} from "./ChunkGrid.ts";

// CONSTANTS
export const TILES_PER_CHUNK = CHUNK_SAMPLES / TILE_SAMPLES;
export const TILE_SAMPLE_COUNT = TILE_SAMPLES * TILE_SAMPLES;

export type TileKey = `${ChunkKey}:${number}`;

export interface TilePatch {
  readonly tile: TileCoord;
  /**
   * `TILE_SAMPLE_COUNT` heights, row-major by Z.
   */
  readonly heights: Float32Array;
}

export interface TileArea {
  readonly x: number;
  readonly z: number;
  readonly size: number;
}

export class TileCoord {
  readonly chunk: ChunkCoord;
  readonly x: number;
  readonly z: number;
  readonly tier: ChunkTier;

  static containing(
    sampleX: number,
    sampleZ: number
  ): TileCoord {
    const chunk = ChunkCoord.containing(sampleX, sampleZ);
    const origin = chunk.originSample;

    return new TileCoord(
      chunk,
      Math.floor((sampleX - origin.x) / TILE_SAMPLES),
      Math.floor((sampleZ - origin.z) / TILE_SAMPLES)
    );
  }

  static fromIndex(
    chunk: ChunkCoord,
    index: number,
    tier: ChunkTier = 1
  ): TileCoord {
    const side = ChunkGrid.at(tier).tilesPerSide;

    return new TileCoord(chunk, index % side, Math.floor(index / side), tier);
  }

  static all(
    chunk: ChunkCoord,
    tier: ChunkTier = 1
  ): TileCoord[] {
    return Array.from(
      { length: ChunkGrid.at(tier).tileCount },
      (_, index) => TileCoord.fromIndex(chunk, index, tier)
    );
  }

  constructor(
    chunk: ChunkCoord,
    x: number,
    z: number,
    tier: ChunkTier = 1
  ) {
    const side = ChunkGrid.at(tier).tilesPerSide;
    if (![x, z].every((value) => Number.isInteger(value) && value >= 0 && value < side)) {
      throw new RangeError(
        `Tile coordinates at x${tier} must be integers in [0, ${side - 1}], got (${x}, ${z}).`
      );
    }

    this.chunk = chunk;
    this.x = x;
    this.z = z;
    this.tier = tier;
  }

  get index(): number {
    return this.z * ChunkGrid.at(this.tier).tilesPerSide + this.x;
  }

  get key(): TileKey {
    return `${this.chunk.key}:${this.index}`;
  }

  get localGrid(): SamplePoint {
    return {
      x: this.x * TILE_SAMPLES,
      z: this.z * TILE_SAMPLES
    };
  }

  get area(): TileArea {
    const size = TILE_SAMPLES / this.tier;

    return { x: this.x * size, z: this.z * size, size };
  }

  get originSample(): SamplePoint {
    const { x, z } = this.chunk.originSample;
    const { area } = this;

    return {
      x: x + area.x,
      z: z + area.z
    };
  }
}
