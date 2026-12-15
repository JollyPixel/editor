// Import Third-party Dependencies
import {
  ChunkCoord,
  isOverviewTile,
  type ChunkChannel,
  type ChunkKey
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { ChunkPart } from "../ChunkPart.ts";
import { chunkImage } from "../TerrainImage.ts";
import type {
  TerrainCommandSpec,
  TerrainCommandSpecs
} from "./TerrainCommandSpec.ts";
import { tileWrite } from "./TerrainWrite.ts";
import {
  patchedTile,
  patchedTiles,
  TILE_COMMANDS,
  type TileCommands,
  type TilePatchCommand
} from "./TileCommands.ts";

// CONSTANTS
export const PATCH_COMMANDS: TerrainCommandSpecs<TilePatchCommand["action"]> = {
  "heights-patched": patchSpec("Sculpt", TILE_COMMANDS.heights),
  "splat-patched": patchSpec("Paint", TILE_COMMANDS.splat),
  "holes-patched": patchSpec("Edit holes", TILE_COMMANDS.holes)
};

function patchSpec<TName extends ChunkChannel>(
  label: string,
  commands: TileCommands<TName>
): TerrainCommandSpec<TilePatchCommand<TName>> {
  const { channel } = commands;

  return {
    label,
    accepts: ({ terrain }, { tiles }) => commands.decodeAll(tiles) !== null &&
      tiles.every((tile) => commands.fits(terrain, tile)),
    apply: ({ terrain }, { action, tiles }) => {
      const patches = commands.decodeAll(tiles);
      if (patches === null) {
        throw new RangeError(`Terrain command "${action}" has invalid data.`);
      }
      for (const patch of patches) {
        channel.write(terrain, patch);
      }
    },
    image: ({ terrain }, command) => {
      return {
        chunks: patchedChunks(command).map((coord) => chunkImage(terrain, coord))
      };
    },
    invert: ({ terrain }, command) => [commands.current(terrain, command)],
    writes: (command) => patchedTiles(command).map((tile) => tileWrite(channel, tile)),
    parts: (command) => patchedChunks(command).map((coord) => new ChunkPart(coord, channel.name)),
    outside: (command) => {
      if (!channel.inOverview) {
        return null;
      }

      const outside = commands.filter(command, (encoded) => {
        const tile = patchedTile(encoded);

        return tile !== null && isOverviewTile(tile);
      });

      return outside.tiles.length === 0 ? null : outside;
    }
  };
}

function patchedChunks(
  command: TilePatchCommand
): ChunkCoord[] {
  const chunks = new Map<ChunkKey, ChunkCoord>();
  for (const { x, z } of command.tiles) {
    const coord = new ChunkCoord(x, z);
    chunks.set(coord.key, coord);
  }

  return [...chunks.values()];
}
