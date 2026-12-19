// Import Third-party Dependencies
import {
  chunkOverview,
  ChunkCoord,
  decodeHeightBytes,
  decodeOverviewDetail,
  encodeHeightBytes,
  encodeOverviewDetail,
  OVERVIEW_SAMPLE_COUNT,
  TerrainChunk,
  type ChunkKey,
  type OverviewDetail,
  type Terrain,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import type { TerrainCommandFor } from "../types.ts";
import { TILE_COMMANDS } from "./TileCommands.ts";

type HeightsCommand = TerrainCommandFor<"heights-patched">;
export type EncodedOverviewPatch = NonNullable<HeightsCommand["overviews"]>[number];

export interface OverviewPatch {
  readonly coord: ChunkCoord;
  readonly samples: Float32Array;
  readonly detail: OverviewDetail | undefined;
}

export function overviewPatch(
  chunk: TerrainChunk
): EncodedOverviewPatch {
  const { samples, detail } = chunkOverview(chunk);

  return encodePatch({ coord: chunk.coord, samples, detail });
}

function encodePatch(
  patch: OverviewPatch
): EncodedOverviewPatch {
  const { coord: { x, z }, samples, detail } = patch;

  return { x, z, samples: encodeHeightBytes(samples), ...encodeOverviewDetail(detail) };
}

export function overviewCommand(
  chunk: TerrainChunk
): HeightsCommand {
  return {
    action: "heights-patched",
    tiles: [],
    overviews: [overviewPatch(chunk)]
  };
}

export function currentOverviews(
  terrain: TerrainReader,
  command: HeightsCommand
): EncodedOverviewPatch[] {
  return (command.overviews ?? []).flatMap(({ x, z }) => {
    const coord = new ChunkCoord(x, z);
    const samples = terrain.overview.samples(coord);
    const detail = terrain.overview.detail(coord);

    return samples === undefined ? [] : [encodePatch({ coord, samples, detail })];
  });
}

export function decodeOverviewPatches(
  encoded: readonly EncodedOverviewPatch[]
): OverviewPatch[] | null {
  const patches: OverviewPatch[] = [];
  for (const { x, z, samples, detail } of encoded) {
    const decoded = decodeHeightBytes(samples, OVERVIEW_SAMPLE_COUNT);
    if (decoded === null) {
      return null;
    }
    patches.push({
      coord: new ChunkCoord(x, z),
      samples: decoded,
      detail: decodeOverviewDetail(detail)
    });
  }

  return patches;
}

export function writeOverviews(
  terrain: Terrain,
  patches: readonly OverviewPatch[]
): void {
  for (const { coord, samples, detail } of patches) {
    if (!terrain.has(coord)) {
      terrain.writeOverview(coord, samples, detail);
    }
  }
}

export function editedOverviews(
  command: HeightsCommand,
  terrain: Pick<TerrainReader, "chunk">
): EncodedOverviewPatch[] {
  const edited = new Map<ChunkKey, TerrainChunk>();
  for (const patch of TILE_COMMANDS.heights.decodeAll(command.tiles) ?? []) {
    const { chunk: coord } = patch.tile;
    let copy = edited.get(coord.key);
    if (copy === undefined) {
      const chunk = terrain.chunk(coord);
      if (chunk === undefined || chunk.tier !== patch.tile.tier) {
        continue;
      }
      copy = new TerrainChunk(chunk.contents());
      edited.set(coord.key, copy);
    }
    copy.writeTile(patch.tile.x, patch.tile.z, patch.heights);
  }

  return [...edited.values()].map(overviewPatch);
}
