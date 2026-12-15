// Import Internal Dependencies
import { CHUNK_SAMPLES } from "./ChunkCoord.ts";

// CONSTANTS
export const CHUNK_TIERS = [1, 2, 4] as const;
export const TILE_SAMPLES = 16;

export type ChunkTier = typeof CHUNK_TIERS[number];

export class ChunkGrid {
  static readonly #byTier: Readonly<Record<ChunkTier, ChunkGrid>> = {
    1: new ChunkGrid(1),
    2: new ChunkGrid(2),
    4: new ChunkGrid(4)
  };

  readonly tier: ChunkTier;
  readonly resolution: number;
  readonly sampleCount: number;
  readonly holeBytes: number;
  readonly tilesPerSide: number;
  readonly tileCount: number;

  static at(
    tier: ChunkTier
  ): ChunkGrid {
    return ChunkGrid.#byTier[tier];
  }

  static all(): ChunkGrid[] {
    return CHUNK_TIERS.map((tier) => ChunkGrid.at(tier));
  }

  static fromSampleCount(
    count: number
  ): ChunkGrid | null {
    return ChunkGrid.all().find(({ sampleCount }) => sampleCount === count) ?? null;
  }

  static fromHoleBytes(
    bytes: number
  ): ChunkGrid | null {
    return ChunkGrid.all().find(({ holeBytes }) => holeBytes === bytes) ?? null;
  }

  private constructor(
    tier: ChunkTier
  ) {
    this.tier = tier;
    this.resolution = CHUNK_SAMPLES * tier;
    this.sampleCount = this.resolution ** 2;
    this.holeBytes = this.sampleCount / 8;
    this.tilesPerSide = this.resolution / TILE_SAMPLES;
    this.tileCount = this.tilesPerSide ** 2;
  }
}
