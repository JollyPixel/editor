// Import Third-party Dependencies
import {
  ChunkContents,
  ChunkPlacement,
  encodeHeightBytes,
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
import { overviewCommand } from "./command/overviewPatches.ts";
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
    const overviews: PairedCommands[] = [];
    for (const chunk of this.#current.values()) {
      const block = new TerrainChunk(new ChunkContents(chunk.coord, {
        heights: raster.block(chunk.coord)
      }));
      if (chunk.tier === block.tier) {
        tiles.push(...this.#heightTiles(block));
        if (!this.#terrain.has(chunk.coord)) {
          overviews.push({ forward: [overviewCommand(block)], backward: [overviewCommand(chunk)] });
        }
      }
      else {
        plan.push({
          forward: [
            {
              ...currentTier(block),
              ...(chunk.holes.empty ? {} : { holes: chunk.holes.resample(block.tier).copy() })
            },
            overviewCommand(block)
          ],
          backward: [currentTier(chunk), overviewCommand(chunk)]
        });
      }
    }

    return [...plan, ...this.#pairs(TILE_COMMANDS.heights, tiles), ...overviews];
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

  #heightTiles(
    chunk: TerrainChunk
  ): EncodedTile<"heights">[] {
    return TileCoord.all(chunk.coord, chunk.tier).map((tile) => TILE_COMMANDS.heights.encode({
      tile,
      heights: chunk.tileHeights(tile.x, tile.z)
    }));
  }
}
