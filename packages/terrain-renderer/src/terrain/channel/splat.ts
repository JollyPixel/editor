// Import Internal Dependencies
import {
  SPLAT_TEXEL_COUNT,
  SPLAT_TILE_TEXEL_COUNT
} from "../chunk/SplatMap.ts";
import { SplatTexels } from "../chunk/SplatTexels.ts";
import type { TerrainChannel } from "./TerrainChannel.ts";

// CONSTANTS
export const SPLAT_CHANNEL: TerrainChannel<"splat"> = {
  name: "splat",
  inOverview: true,

  tileTier: () => 1,
  encodeChunk: (chunk) => chunk.splat.copy().encode(),
  decodeChunk: (bytes) => {
    const splat = SplatTexels.decode(bytes, SPLAT_TEXEL_COUNT);

    return splat === null ? null : { splat };
  },
  encodeTile: ({ splat }) => splat.encode(),
  decodeTile: (tile, bytes) => {
    const splat = SplatTexels.decode(bytes, SPLAT_TILE_TEXEL_COUNT);

    return splat === null ? null : { tile, splat };
  },

  read: (chunk, tile) => {
    return { tile, splat: chunk.splat.tile(tile.x, tile.z) };
  },
  write: (terrain, { tile, splat }) => {
    if (terrain.has(tile.chunk)) {
      terrain.writeSplatTile(tile, splat);
    }
    else {
      terrain.writeOverviewSplatTile(tile, splat);
    }
  }
};
