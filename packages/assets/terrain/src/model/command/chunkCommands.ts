// Import Third-party Dependencies
import {
  CHUNK_CHANNELS,
  CHUNK_TIERS,
  chunkOverview,
  ChunkContents,
  ChunkCoord,
  ChunkPlacement,
  encodeHeightBytes,
  TERRAIN_CHANNELS,
  TerrainChunk,
  TileCoord,
  type ChunkChannel
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { ChunkPart } from "../ChunkPart.ts";
import { chunkImage } from "../TerrainImage.ts";
import type { TerrainCommandFor } from "../types.ts";
import type { TerrainCommandSpecs } from "./TerrainCommandSpec.ts";
import { overviewCommand } from "./overviewPatches.ts";
import {
  chunkWrite,
  tierWrite,
  tileWrite,
  type TerrainWrite
} from "./TerrainWrite.ts";

// CONSTANTS
const kTieredChannels = ["heights", "holes"] as const;

export const CHUNK_COMMANDS: TerrainCommandSpecs<"chunk-added" | "chunk-removed" | "tier-changed"> = {
  "chunk-added": {
    label: "Add chunk",
    accepts: ({ terrain }, command) => {
      const coord = new ChunkCoord(command.x, command.z);

      return new ChunkPlacement(terrain).canAdd(coord) && ChunkContents.decode(coord, command) !== null;
    },
    apply: ({ terrain }, command, loads) => {
      const coord = new ChunkCoord(command.x, command.z);
      const contents = ChunkContents.decode(coord, command);
      if (contents === null) {
        throw new RangeError(`Terrain command "${command.action}" has invalid data.`);
      }
      if (loads(coord)) {
        terrain.addChunk(coord, contents);

        return;
      }

      const chunk = new TerrainChunk(contents);
      const { samples, detail } = chunkOverview(chunk);
      terrain.addUnloadedChunk(coord, samples, chunk.splat.overviewMaterials(), detail);
    },
    image: ({ terrain }, { x, z }) => {
      return { chunks: [chunkImage(terrain, new ChunkCoord(x, z))] };
    },
    invert: (_model, { x, z }) => [{ action: "chunk-removed", x, z }],
    writes: ({ x, z }) => wholeChunkWrites(new ChunkCoord(x, z)),
    parts: ({ x, z }) => ChunkPart.all(new ChunkCoord(x, z))
  },

  "chunk-removed": {
    label: "Remove chunk",
    accepts: ({ terrain }, { x, z }) => new ChunkPlacement(terrain).canRemove(new ChunkCoord(x, z)),
    apply: ({ terrain }, { x, z }) => {
      terrain.removeChunk(new ChunkCoord(x, z));
    },
    image: ({ terrain }, { x, z }) => {
      return { chunks: [chunkImage(terrain, new ChunkCoord(x, z))] };
    },
    invert: ({ terrain }, { x, z }) => {
      const chunk = terrain.chunk(new ChunkCoord(x, z));

      return chunk === undefined ?
        [] :
        [{ action: "chunk-added", ...chunk.contents().encode() }];
    },
    writes: ({ x, z }) => wholeChunkWrites(new ChunkCoord(x, z)),
    parts: ({ x, z }) => ChunkPart.all(new ChunkCoord(x, z))
  },

  "tier-changed": {
    label: "Change detail",
    accepts: ({ terrain }, command) => {
      const coord = new ChunkCoord(command.x, command.z);

      return terrain.knows(coord) && ChunkContents.decode(coord, command)?.grid.tier === command.tier;
    },
    apply: ({ terrain }, command) => {
      const coord = new ChunkCoord(command.x, command.z);
      const contents = ChunkContents.decode(coord, command);
      if (contents === null) {
        throw new RangeError(`Terrain command "${command.action}" has invalid data.`);
      }
      if (terrain.has(coord)) {
        terrain.changeTier(coord, contents.heights, contents.holes);
      }
    },
    image: ({ terrain }, { x, z }) => {
      return { chunks: [chunkImage(terrain, new ChunkCoord(x, z))] };
    },
    invert: ({ terrain }, { x, z }) => {
      const chunk = terrain.chunk(new ChunkCoord(x, z));

      return chunk === undefined ? [] : [currentTier(chunk)];
    },
    writes: ({ x, z }) => {
      const coord = new ChunkCoord(x, z);

      return [tierWrite(coord), ...channelWrites(coord, kTieredChannels)];
    },
    parts: ({ x, z }) => kTieredChannels.map((channel) => new ChunkPart(new ChunkCoord(x, z), channel)),
    outside: (command) => {
      const coord = new ChunkCoord(command.x, command.z);
      const contents = ChunkContents.decode(coord, command);

      return contents === null ? null : overviewCommand(new TerrainChunk(contents));
    }
  }
};

export function currentTier(
  chunk: TerrainChunk
): TerrainCommandFor<"tier-changed"> {
  return {
    action: "tier-changed",
    x: chunk.coord.x,
    z: chunk.coord.z,
    tier: chunk.tier,
    heights: encodeHeightBytes(chunk.copyHeights()),
    ...(chunk.holes.empty ? {} : { holes: chunk.holes.copy() })
  };
}

function wholeChunkWrites(
  coord: ChunkCoord
): TerrainWrite[] {
  return [chunkWrite(coord), tierWrite(coord), ...channelWrites(coord, CHUNK_CHANNELS)];
}

function channelWrites(
  coord: ChunkCoord,
  names: readonly ChunkChannel[]
): TerrainWrite[] {
  return names.flatMap((name) => {
    const channel = TERRAIN_CHANNELS[name];
    const tiers = new Set(CHUNK_TIERS.map((tier) => channel.tileTier(tier)));

    return [...tiers].flatMap(
      (tier) => TileCoord.all(coord, tier).map((tile) => tileWrite(channel, tile))
    );
  });
}
