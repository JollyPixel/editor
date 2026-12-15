// Import Third-party Dependencies
import type {
  ChannelPatches,
  ChunkChannel,
  TerrainChannel,
  TileCoord,
  TileKey
} from "@jolly-pixel/terrain.renderer";

export interface PreviewTile<TName extends ChunkChannel = ChunkChannel> {
  readonly patch: ChannelPatches[TName];
  readonly order: number;
}

export class PreviewLayer<TName extends ChunkChannel = ChunkChannel> {
  readonly channel: TerrainChannel<TName>;

  #tiles = new Map<TileKey, PreviewTile<TName>>();

  constructor(
    channel: TerrainChannel<TName>
  ) {
    this.channel = channel;
  }

  get size(): number {
    return this.#tiles.size;
  }

  tiles(): IterableIterator<PreviewTile<TName>> {
    return this.#tiles.values();
  }

  tile(
    key: TileKey
  ): PreviewTile<TName> | undefined {
    return this.#tiles.get(key);
  }

  write(
    tile: PreviewTile<TName>
  ): void {
    this.#tiles.set(tile.patch.tile.key, tile);
  }

  take(): ChannelPatches[TName][] {
    const patches = Array.from(this.#tiles.values(), ({ patch }) => patch);
    this.#tiles.clear();

    return patches;
  }

  forget(
    covers: (tile: TileCoord) => boolean
  ): TileCoord[] {
    const forgotten: TileCoord[] = [];
    for (const [key, { patch: { tile } }] of this.#tiles) {
      if (covers(tile)) {
        this.#tiles.delete(key);
        forgotten.push(tile);
      }
    }

    return forgotten;
  }
}
