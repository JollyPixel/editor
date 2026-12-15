// Import Internal Dependencies
import { HEIGHT_RANGE } from "../chunk/HeightRange.ts";
import { ChunkGrid } from "../grid/ChunkGrid.ts";
import { TILE_SAMPLE_COUNT } from "../grid/TileCoord.ts";
import type { TerrainChannel } from "./TerrainChannel.ts";

// CONSTANTS
const kBytesPerHeight = Float32Array.BYTES_PER_ELEMENT;

export const HEIGHT_CHANNEL: TerrainChannel<"heights"> = {
  name: "heights",
  inOverview: true,

  tileTier: (tier) => tier,
  encodeChunk: (chunk) => encodeHeightBytes(chunk.copyHeights()),
  decodeChunk: (bytes) => {
    const grid = ChunkGrid.fromSampleCount(bytes.byteLength / kBytesPerHeight);
    const heights = grid === null ? null : decodeHeightBytes(bytes, grid.sampleCount);

    return heights === null ? null : { heights };
  },
  encodeTile: ({ heights }) => encodeHeightBytes(heights),
  decodeTile: (tile, bytes) => {
    const heights = decodeHeightBytes(bytes, TILE_SAMPLE_COUNT);

    return heights === null ? null : { tile, heights };
  },

  read: (chunk, tile) => {
    return { tile, heights: chunk.tileHeights(tile.x, tile.z) };
  },
  write: (terrain, { tile, heights }) => {
    if (terrain.has(tile.chunk)) {
      terrain.writeTile(tile, heights);
    }
    else {
      terrain.writeOverviewTile(tile, heights);
    }
  }
};

export function encodeHeightBytes(
  heights: Float32Array
): Uint8Array {
  const bytes = new Uint8Array(heights.length * kBytesPerHeight);
  const view = new DataView(bytes.buffer);
  heights.forEach((height, index) => {
    view.setFloat32(index * kBytesPerHeight, height, true);
  });

  return bytes;
}

export function decodeHeightBytes(
  bytes: Uint8Array,
  count: number
): Float32Array | null {
  if (bytes.byteLength !== count * kBytesPerHeight) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const heights = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    heights[index] = view.getFloat32(index * kBytesPerHeight, true);
  }

  return HEIGHT_RANGE.holds(heights) ? heights : null;
}
