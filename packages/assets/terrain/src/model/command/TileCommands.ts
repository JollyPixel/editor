// Import Third-party Dependencies
import {
  ChunkCoord,
  ChunkGrid,
  TERRAIN_CHANNELS,
  TileCoord,
  type ChannelPatches,
  type ChunkChannel,
  type ChunkTier,
  type TerrainChannel,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { MAX_PATCH_TILES } from "../TerrainCommand.schema.ts";
import type { TerrainCommand } from "../types.ts";

export interface PatchTile {
  readonly x: number;
  readonly z: number;
  readonly tile: number;
  readonly tier?: ChunkTier;
}

interface EncodedTileAddress extends PatchTile {
  readonly tier?: Exclude<ChunkTier, 1>;
}

type EncodedTiles = {
  [TName in ChunkChannel]: EncodedTileAddress & { readonly [TKey in TName]: Uint8Array; };
};

type TilePatchCommands = {
  [TName in ChunkChannel]: {
    readonly action: `${TName}-patched`;
    readonly tiles: EncodedTiles[TName][];
  };
};

export type EncodedTile<
  TName extends ChunkChannel = ChunkChannel
> = EncodedTiles[TName];

export type TilePatchCommand<
  TName extends ChunkChannel = ChunkChannel
> = TilePatchCommands[TName];

interface TileWire<TName extends ChunkChannel> {
  bytes(encoded: EncodedTile<TName>): Uint8Array;
  tile(address: EncodedTileAddress, bytes: Uint8Array): EncodedTile<TName>;
  command(tiles: EncodedTile<TName>[]): TilePatchCommand<TName>;
}

export class TileCommands<TName extends ChunkChannel = ChunkChannel> {
  readonly channel: TerrainChannel<TName>;

  #wire: TileWire<TName>;

  constructor(
    channel: TerrainChannel<TName>,
    wire: TileWire<TName>
  ) {
    this.channel = channel;
    this.#wire = wire;
  }

  encode(
    patch: ChannelPatches[TName]
  ): EncodedTile<TName> {
    const { chunk, index, tier } = patch.tile;

    return this.#wire.tile(
      {
        x: chunk.x,
        z: chunk.z,
        tile: index,
        ...(tier === 1 ? {} : { tier })
      },
      this.channel.encodeTile(patch)
    );
  }

  decode(
    encoded: EncodedTile<TName>
  ): ChannelPatches[TName] | null {
    const tile = patchedTile(encoded);

    return tile === null ? null : this.channel.decodeTile(tile, this.#wire.bytes(encoded));
  }

  decodeAll(
    tiles: Iterable<EncodedTile<TName>>
  ): ChannelPatches[TName][] | null {
    const patches = new Map<string, ChannelPatches[TName]>();
    for (const encoded of tiles) {
      const patch = this.decode(encoded);
      if (patch === null || patches.has(patch.tile.key)) {
        return null;
      }
      patches.set(patch.tile.key, patch);
    }

    return [...patches.values()];
  }

  * batches(
    tiles: readonly EncodedTile<TName>[]
  ): IterableIterator<TilePatchCommand<TName>> {
    for (let start = 0; start < tiles.length; start += MAX_PATCH_TILES) {
      yield this.#wire.command(tiles.slice(start, start + MAX_PATCH_TILES));
    }
  }

  filter(
    command: TilePatchCommand<TName>,
    keep: (tile: EncodedTile<TName>) => boolean
  ): TilePatchCommand<TName> {
    const tiles: readonly EncodedTile<TName>[] = command.tiles;

    return this.#wire.command(tiles.filter(keep));
  }

  current(
    terrain: Pick<TerrainReader, "chunk">,
    command: TilePatchCommand<TName>
  ): TilePatchCommand<TName> {
    return this.#wire.command(patchedTiles(command).flatMap((tile) => {
      const chunk = terrain.chunk(tile.chunk);

      return chunk !== undefined && this.channel.tileTier(chunk.tier) === tile.tier ?
        [this.encode(this.channel.read(chunk, tile))] :
        [];
    }));
  }

  handles(
    command: TerrainCommand
  ): command is TilePatchCommand<TName> {
    return command.action === `${this.channel.name}-patched`;
  }

  fits(
    terrain: Pick<TerrainReader, "chunk" | "knows">,
    { x, z, tier = 1 }: PatchTile
  ): boolean {
    const coord = new ChunkCoord(x, z);
    const chunk = terrain.chunk(coord);

    return terrain.knows(coord) &&
      (chunk === undefined || this.channel.tileTier(chunk.tier) === tier);
  }
}

// CONSTANTS
export const TILE_COMMANDS: {
  readonly [TName in ChunkChannel]: TileCommands<TName>;
} = {
  heights: new TileCommands(TERRAIN_CHANNELS.heights, {
    bytes: ({ heights }) => heights,
    tile: (tile, heights) => {
      return { ...tile, heights };
    },
    command: (tiles) => {
      return { action: "heights-patched", tiles };
    }
  }),
  splat: new TileCommands(TERRAIN_CHANNELS.splat, {
    bytes: ({ splat }) => splat,
    tile: (tile, splat) => {
      return { ...tile, splat };
    },
    command: (tiles) => {
      return { action: "splat-patched", tiles };
    }
  }),
  holes: new TileCommands(TERRAIN_CHANNELS.holes, {
    bytes: ({ holes }) => holes,
    tile: (tile, holes) => {
      return { ...tile, holes };
    },
    command: (tiles) => {
      return { action: "holes-patched", tiles };
    }
  })
};

const kByAction: Readonly<Record<TilePatchCommand["action"], TileCommands>> = {
  "heights-patched": TILE_COMMANDS.heights,
  "splat-patched": TILE_COMMANDS.splat,
  "holes-patched": TILE_COMMANDS.holes
};

export function isTilePatchCommand<TCommand extends TerrainCommand>(
  command: TCommand
): command is Extract<TCommand, TilePatchCommand> {
  return command.action in kByAction;
}

export function tileCommands(
  command: TilePatchCommand
): TileCommands {
  return kByAction[command.action];
}

export function patchedTile(
  { x, z, tile, tier = 1 }: PatchTile
): TileCoord | null {
  return tile < ChunkGrid.at(tier).tileCount ? TileCoord.fromIndex(new ChunkCoord(x, z), tile, tier) : null;
}

export function patchedTileKey(
  { x, z, tile, tier = 1 }: PatchTile
): string {
  return `${x},${z}:${tier}:${tile}`;
}

export function patchedTiles(
  command: TilePatchCommand
): TileCoord[] {
  return command.tiles.flatMap((tile) => patchedTile(tile) ?? []);
}
