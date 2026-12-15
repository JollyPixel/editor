// Import Internal Dependencies
import type { ChunkChannel } from "./channel/TerrainChannel.ts";
import type { ChunkCoord } from "./grid/ChunkCoord.ts";
import type { TileCoord } from "./grid/TileCoord.ts";

export type TerrainEvents = {
  chunkAdded: (coord: ChunkCoord) => void;
  chunkRemoved: (coord: ChunkCoord) => void;
  tilesChanged: (channel: ChunkChannel, tiles: readonly TileCoord[]) => void;
  overviewChanged: (coords: readonly ChunkCoord[]) => void;
  reset: () => void;
};

export interface TerrainChanges {
  subscribe<TEvent extends keyof TerrainEvents>(
    event: TEvent,
    listener: TerrainEvents[TEvent]
  ): () => void;
}
