// Import Third-party Dependencies
import {
  ChunkContents,
  ChunkPlacement,
  encodeHeightBytes,
  isOverviewTile,
  SplatMap,
  TerrainChunk,
  TileCoord,
  type ChunkChannel,
  type ChunkCoord,
  type ChunkKey,
  type ChunkRect,
  type HeightRaster,
  type SplatRaster,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { currentTier } from "./command/chunkCommands.ts";
import {
  TILE_COMMANDS,
  type EncodedTile,
  type TileCommands
} from "./command/TileCommands.ts";
import type { TerrainCommand } from "./types.ts";

export interface PairedCommands {
  readonly forward: readonly TerrainCommand[];
  readonly backward: readonly TerrainCommand[];
}

export class TerrainImport {
  #terrain: TerrainReader;
  #current: ReadonlyMap<ChunkKey, TerrainChunk>;

  static from(
    terrain: TerrainReader,
    rect: ChunkRect,
    before: readonly ChunkContents[]
  ): TerrainImport | null {
    const current = new Map(before.map((contents) => [
      contents.coord.key,
      new TerrainChunk(contents)
    ]));
    const known = rect.coords().filter((coord) => terrain.knows(coord));
    const unchanged = known.length === current.size && known.every((coord) => {
      const chunk = current.get(coord.key);

      return chunk !== undefined && (terrain.chunk(coord)?.tier ?? chunk.tier) === chunk.tier;
    });

    return unchanged ? new TerrainImport(terrain, current) : null;
  }

  private constructor(
    terrain: TerrainReader,
    current: ReadonlyMap<ChunkKey, TerrainChunk>
  ) {
    this.#terrain = terrain;
    this.#current = current;
  }

  heights(
    raster: HeightRaster
  ): PairedCommands[] | null {
    const placement = new ChunkPlacement(this.#terrain);
    const added = placement.additionOrder(raster.rect);
    if (added === null || placement.importRefusal(raster.rect) !== null) {
      return null;
    }

    const plan = added.map((coord): PairedCommands => {
      const { x, z } = coord;

      return {
        forward: [{ action: "chunk-added", x, z, heights: encodeHeightBytes(raster.block(coord)) }],
        backward: [{ action: "chunk-removed", x, z }]
      };
    });

    const tiles: EncodedTile<"heights">[] = [];
    for (const chunk of this.#current.values()) {
      const block = new TerrainChunk(new ChunkContents(chunk.coord, {
        heights: raster.block(chunk.coord)
      }));
      if (chunk.tier === block.tier) {
        tiles.push(...this.#heightTiles(block));
      }
      else {
        plan.push({
          forward: [
            {
              ...currentTier(block),
              ...(chunk.holes.empty ? {} : { holes: chunk.holes.resample(block.tier).copy() })
            },
            this.#overviewTiles(block)
          ],
          backward: [currentTier(chunk), this.#overviewTiles(chunk)]
        });
      }
    }

    return [...plan, ...this.#pairs(TILE_COMMANDS.heights, tiles)];
  }

  splat(
    raster: SplatRaster
  ): PairedCommands[] {
    const tiles = [...this.#current.values()].flatMap(({ coord, splat }) => {
      const blended = new SplatMap(raster.blend({ coord, splat: splat.copy() }));

      return TileCoord.all(coord).map((tile) => TILE_COMMANDS.splat.encode({
        tile,
        splat: blended.tile(tile.x, tile.z)
      }));
    });

    return this.#pairs(TILE_COMMANDS.splat, tiles);
  }

  #pairs<TName extends ChunkChannel>(
    commands: TileCommands<TName>,
    tiles: readonly EncodedTile<TName>[]
  ): PairedCommands[] {
    const reader = { chunk: (coord: ChunkCoord) => this.#current.get(coord.key) };

    return Array.from(commands.batches(tiles), (forward) => {
      return { forward: [forward], backward: [commands.current(reader, forward)] };
    });
  }

  #overviewTiles(
    chunk: TerrainChunk
  ): TerrainCommand {
    return {
      action: "heights-patched",
      tiles: this.#heightTiles(chunk, isOverviewTile)
    };
  }

  #heightTiles(
    chunk: TerrainChunk,
    keep: (tile: TileCoord) => boolean = () => true
  ): EncodedTile<"heights">[] {
    return TileCoord.all(chunk.coord, chunk.tier)
      .filter(keep)
      .map((tile) => TILE_COMMANDS.heights.encode({
        tile,
        heights: chunk.tileHeights(tile.x, tile.z)
      }));
  }
}
