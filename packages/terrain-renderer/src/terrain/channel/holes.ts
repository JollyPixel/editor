// Import Internal Dependencies
import { HOLE_TILE_BYTES } from "../chunk/HoleMask.ts";
import { ChunkGrid } from "../grid/ChunkGrid.ts";
import type { TerrainChannel } from "./TerrainChannel.ts";

// CONSTANTS
export const HOLE_CHANNEL: TerrainChannel<"holes"> = {
  name: "holes",
  inOverview: false,

  tileTier: (tier) => tier,
  encodeChunk: (chunk) => (chunk.holes.empty ? null : chunk.holes.copy()),
  decodeChunk: (bytes) => (
    ChunkGrid.fromHoleBytes(bytes.length) === null ? null : { holes: bytes.slice() }
  ),
  encodeTile: ({ holes }) => holes.slice(),
  decodeTile: (tile, bytes) => (
    bytes.length === HOLE_TILE_BYTES ? { tile, holes: bytes.slice() } : null
  ),

  read: (chunk, tile) => {
    return { tile, holes: chunk.holes.tile(tile.x, tile.z) };
  },
  write: (terrain, { tile, holes }) => {
    if (terrain.has(tile.chunk)) {
      terrain.writeHoleTile(tile, holes);
    }
  }
};
