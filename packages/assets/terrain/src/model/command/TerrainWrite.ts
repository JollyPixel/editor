// Import Third-party Dependencies
import type {
  ChunkCoord,
  TerrainChannel,
  TerrainModelReader,
  TileCoord
} from "@jolly-pixel/terrain.renderer";

// CONSTANTS
const kChannelTags: Readonly<Record<TerrainChannel["name"], string>> = {
  heights: "h",
  splat: "s",
  holes: "x"
};

export interface TerrainWrite {
  readonly key: string;
  read(model: TerrainModelReader): unknown;
}

export function chunkWrite(
  chunk: ChunkCoord
): TerrainWrite {
  return {
    key: chunkKey(chunk),
    read: ({ terrain }) => terrain.has(chunk)
  };
}

export function tierWrite(
  chunk: ChunkCoord
): TerrainWrite {
  return {
    key: `${chunkKey(chunk)}:tier`,
    read: ({ terrain }) => terrain.chunk(chunk)?.tier
  };
}

export function tileWrite(
  channel: TerrainChannel,
  tile: TileCoord
): TerrainWrite {
  const tier = tile.tier === 1 ? "" : tile.tier;

  return {
    key: `${chunkKey(tile.chunk)}:${kChannelTags[channel.name]}${tier}:${tile.index}`,
    read: ({ terrain }) => {
      const chunk = terrain.chunk(tile.chunk);

      return chunk !== undefined && channel.tileTier(chunk.tier) === tile.tier ?
        Array.from(channel.encodeTile(channel.read(chunk, tile))) :
        undefined;
    }
  };
}

function chunkKey(
  { x, z }: ChunkCoord
): string {
  return `chunk:${x},${z}`;
}
