// Import Internal Dependencies
import type { TerrainChunk } from "../terrain/chunk/TerrainChunk.ts";
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  type SamplePoint
} from "../terrain/grid/ChunkCoord.ts";
import {
  ChunkGrid,
  type ChunkTier
} from "../terrain/grid/ChunkGrid.ts";
import { TileCoord } from "../terrain/grid/TileCoord.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";

export interface ChunkTile {
  readonly chunk: TerrainChunk;
  readonly tile: TileCoord;
}

export class GroundRect {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;

  static around(
    points: readonly SamplePoint[],
    margin: number
  ): GroundRect {
    const xs = points.map(({ x }) => x);
    const zs = points.map(({ z }) => z);

    return new GroundRect(
      { x: Math.min(...xs) - margin, z: Math.min(...zs) - margin },
      { x: Math.max(...xs) + margin, z: Math.max(...zs) + margin }
    );
  }

  constructor(
    min: SamplePoint,
    max: SamplePoint
  ) {
    this.minX = min.x;
    this.minZ = min.z;
    this.maxX = max.x;
    this.maxZ = max.z;
  }

  * tiles(
    terrain: TerrainReader,
    tier?: ChunkTier
  ): IterableIterator<ChunkTile> {
    const first = ChunkCoord.containing(this.minX, this.minZ);
    const last = ChunkCoord.containing(this.maxX, this.maxZ);
    for (let chunkZ = first.z; chunkZ <= last.z; chunkZ++) {
      for (let chunkX = first.x; chunkX <= last.x; chunkX++) {
        const chunk = terrain.chunk(new ChunkCoord(chunkX, chunkZ));
        if (chunk !== undefined) {
          yield* this.#chunkTiles(chunk, tier ?? chunk.tier);
        }
      }
    }
  }

  * #chunkTiles(
    chunk: TerrainChunk,
    tier: ChunkTier
  ): IterableIterator<ChunkTile> {
    const side = ChunkGrid.at(tier).tilesPerSide;
    const size = CHUNK_SAMPLES / side;
    const { x, z } = chunk.coord.originSample;
    const firstX = Math.max(0, Math.floor((this.minX - x) / size));
    const firstZ = Math.max(0, Math.floor((this.minZ - z) / size));
    const lastX = Math.min(side - 1, Math.floor((this.maxX - x) / size));
    const lastZ = Math.min(side - 1, Math.floor((this.maxZ - z) / size));
    for (let tileZ = firstZ; tileZ <= lastZ; tileZ++) {
      for (let tileX = firstX; tileX <= lastX; tileX++) {
        yield { chunk, tile: new TileCoord(chunk.coord, tileX, tileZ, tier) };
      }
    }
  }
}
