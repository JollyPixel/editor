// Import Third-party Dependencies
import {
  fitGrid,
  HoleMask,
  isOverviewTile,
  resampleHoles,
  SPLAT_TEXELS,
  SplatMap,
  TerrainChunk,
  TileCoord,
  type ChunkCoord,
  type ChunkKey,
  type ChunkRect,
  type ChunkTier,
  type TerrainReader,
  type TilePatch
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { encodeHeightBytes } from "../network/heights.ts";
import { patchBatches } from "../network/patchBatches.ts";
import { encodeSplatTilePatch } from "../network/splat.ts";
import { currentTier } from "../network/tierCommands.ts";
import {
  currentTiles,
  type TilePatchCommand
} from "../network/tilePatchCommands.ts";
import { encodeTilePatch } from "../network/tilePatches.ts";
import type { TerrainCommand } from "../network/types.ts";
import {
  additionOrder,
  blendSplat,
  chunkBlock,
  chunksInRect,
  importRefusal,
  type SplatMask
} from "./terrainExchange.ts";
import type { ChunkContents } from "./TerrainStream.ts";

export interface PairedCommands {
  readonly forward: readonly TerrainCommand[];
  readonly backward: readonly TerrainCommand[];
}

type ImportedTerrain = Pick<TerrainReader, "chunk" | "knows" | "touches" | "overview">;
type CurrentChunks = ReadonlyMap<ChunkKey, TerrainChunk>;

export function heightImportPlan(
  terrain: ImportedTerrain,
  rect: ChunkRect,
  tier: ChunkTier,
  heights: Float32Array,
  before: readonly ChunkContents[]
): PairedCommands[] | null {
  const current = currentChunks(terrain, rect, before);
  const added = additionOrder(terrain, chunksInRect(rect));
  if (current === null || added === null || importRefusal(terrain, rect) !== null) {
    return null;
  }

  const plan = added.map((coord): PairedCommands => {
    const { x, z } = coord;
    const block = encodeHeightBytes(chunkBlock(heights, rect, coord, tier));

    return {
      forward: [{ action: "chunk-added", x, z, heights: block }],
      backward: [{ action: "chunk-removed", x, z }]
    };
  });

  const patches: TilePatch[] = [];
  for (const chunk of current.values()) {
    const block = new TerrainChunk(chunk.coord, chunkBlock(heights, rect, chunk.coord, tier));
    if (chunk.tier === tier) {
      patches.push(...tilePatches(block, false));
    }
    else {
      plan.push({
        forward: [
          {
            action: "tier-changed",
            x: block.coord.x,
            z: block.coord.z,
            tier: block.tier,
            heights: encodeHeightBytes(block.copyHeights()),
            ...(chunk.holes.empty ? {} : { holes: resampleHoles(chunk.holes, block.tier) })
          },
          overviewTiles(block)
        ],
        backward: [currentTier(chunk), overviewTiles(chunk)]
      });
    }
  }

  return [...plan, ...batchPairs(current, patches.map(encodeTilePatch), (tiles) => {
    return { action: "heights-patched", tiles };
  })];
}

export function splatImportPlan(
  terrain: ImportedTerrain,
  rect: ChunkRect,
  masks: readonly SplatMask[],
  before: readonly ChunkContents[]
): PairedCommands[] | null {
  const current = currentChunks(terrain, rect, before);
  if (current === null) {
    return null;
  }

  const size = { width: rect.columns * SPLAT_TEXELS, height: rect.rows * SPLAT_TEXELS };
  const fitted = masks.map(({ slot, image }): SplatMask => {
    const top = image.depth === 16 ? 65535 : 255;
    const samples = fitGrid(Float32Array.from(image.samples, (sample) => sample / top * 255), image, size);

    return {
      slot,
      image: { ...size, depth: 8, samples: Uint16Array.from(samples, Math.round) }
    };
  });
  const tiles = before.flatMap((chunk) => {
    const splat = new SplatMap(blendSplat(fitted, rect, chunk));

    return TileCoord.all(chunk.coord).map((tile) => encodeSplatTilePatch({
      tile,
      splat: splat.tile(tile.x, tile.z)
    }));
  });

  return batchPairs(current, tiles, (batch) => {
    return { action: "splat-patched", tiles: batch };
  });
}

function currentChunks(
  terrain: ImportedTerrain,
  rect: ChunkRect,
  before: readonly ChunkContents[]
): CurrentChunks | null {
  const chunks = new Map(before.map(({ coord, heights, splat, holes }) => [
    coord.key,
    new TerrainChunk(
      coord,
      heights,
      new SplatMap(splat),
      holes === undefined ? undefined : new HoleMask(holes)
    )
  ]));
  const known = chunksInRect(rect).filter((coord) => terrain.knows(coord));
  const unchanged = known.length === chunks.size && known.every((coord: ChunkCoord) => {
    const chunk = chunks.get(coord.key);

    return chunk !== undefined && (terrain.chunk(coord)?.tier ?? chunk.tier) === chunk.tier;
  });

  return unchanged ? chunks : null;
}

function batchPairs<TTile>(
  current: CurrentChunks,
  tiles: readonly TTile[],
  command: (batch: TTile[]) => TilePatchCommand
): PairedCommands[] {
  const reader = { chunk: (coord: ChunkCoord) => current.get(coord.key) };

  return Array.from(patchBatches(tiles), (batch) => {
    const forward = command(batch);

    return { forward: [forward], backward: [currentTiles(reader, forward)] };
  });
}

function overviewTiles(
  chunk: TerrainChunk
): TerrainCommand {
  return {
    action: "heights-patched",
    tiles: tilePatches(chunk, true).map(encodeTilePatch)
  };
}

function tilePatches(
  chunk: TerrainChunk,
  overviewOnly: boolean
): TilePatch[] {
  return TileCoord.all(chunk.coord, chunk.tier)
    .filter((tile) => !overviewOnly || isOverviewTile(tile))
    .map((tile) => {
      return { tile, heights: chunk.tileHeights(tile.x, tile.z) };
    });
}
