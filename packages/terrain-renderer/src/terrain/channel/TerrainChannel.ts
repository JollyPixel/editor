// Import Internal Dependencies
import type { ChunkParts } from "../chunk/ChunkContents.ts";
import type { TerrainChunk } from "../chunk/TerrainChunk.ts";
import type { ChunkTier } from "../grid/ChunkGrid.ts";
import type {
  TileCoord,
  TilePatch
} from "../grid/TileCoord.ts";
import type { SplatTexels } from "../chunk/SplatTexels.ts";
import type { Terrain } from "../Terrain.ts";

export interface SplatTilePatch {
  readonly tile: TileCoord;
  readonly splat: SplatTexels;
}

export interface HoleTilePatch {
  readonly tile: TileCoord;
  /**
   * One bit per quad, row-major by Z, least significant bit first.
   */
  readonly holes: Uint8Array;
}

export interface ChannelPatches {
  readonly heights: TilePatch;
  readonly splat: SplatTilePatch;
  readonly holes: HoleTilePatch;
}

export type ChunkChannel = keyof ChannelPatches;
export type ChannelPatch = ChannelPatches[ChunkChannel];

export type ChannelContents = {
  readonly [TName in ChunkChannel]: Required<Pick<ChunkParts, TName>>;
};

export interface TerrainChannel<TName extends ChunkChannel = ChunkChannel> {
  readonly name: TName;
  readonly inOverview: boolean;

  tileTier(tier: ChunkTier): ChunkTier;
  encodeChunk(chunk: TerrainChunk): Uint8Array | null;
  decodeChunk(bytes: Uint8Array): ChannelContents[TName] | null;
  encodeTile(patch: ChannelPatches[TName]): Uint8Array;
  decodeTile(
    tile: TileCoord,
    bytes: Uint8Array
  ): ChannelPatches[TName] | null;
  read(
    chunk: TerrainChunk,
    tile: TileCoord
  ): ChannelPatches[TName];
  write(
    terrain: Terrain,
    patch: ChannelPatches[TName]
  ): void;
}
