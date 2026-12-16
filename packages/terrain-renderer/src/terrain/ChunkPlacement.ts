// Import Internal Dependencies
import type { ChunkCoord } from "./grid/ChunkCoord.ts";
import type { ChunkRect } from "./grid/ChunkRect.ts";
import type { TerrainReader } from "./Terrain.ts";

// CONSTANTS
export const MAX_TERRAIN_CHUNKS = 4096;
export const MAX_LOADED_CHUNKS = 256;
export const MAX_CHUNK_CAPACITY = 1024;
export const CHUNK_COORDINATE_RANGE = {
  min: -128,
  max: 127
} as const;

export type ImportRefusal = "out-of-range" | "too-many-chunks" | "disconnected";

export class ChunkPlacement {
  #terrain: Pick<TerrainReader, "knows" | "touches" | "overview">;

  constructor(
    terrain: Pick<TerrainReader, "knows" | "touches" | "overview">
  ) {
    this.#terrain = terrain;
  }

  canAdd(
    coord: ChunkCoord
  ): boolean {
    const { min, max } = CHUNK_COORDINATE_RANGE;
    const { size } = this.#terrain.overview;

    return [coord.x, coord.z].every((value) => value >= min && value <= max) &&
      !this.#terrain.knows(coord) &&
      size < MAX_TERRAIN_CHUNKS &&
      (size === 0 || this.#terrain.touches(coord));
  }

  canRemove(
    coord: ChunkCoord
  ): boolean {
    return this.#terrain.knows(coord) && this.#terrain.overview.size > 1;
  }

  additionOrder(
    rect: ChunkRect
  ): ChunkCoord[] | null {
    const missing = new Map(
      rect.coords().filter((coord) => !this.#terrain.knows(coord)).map((coord) => [coord.key, coord])
    );
    const count = missing.size;
    const order = this.#terrain.overview.size === 0 ?
      [...missing.values()].slice(0, 1) :
      [...missing.values()].filter((coord) => this.#terrain.touches(coord));
    for (const coord of order) {
      missing.delete(coord.key);
    }
    for (const coord of order) {
      for (const neighbour of coord.neighbours()) {
        if (missing.delete(neighbour.key)) {
          order.push(neighbour);
        }
      }
    }

    return order.length === count ? order : null;
  }

  importRefusal(
    rect: ChunkRect
  ): ImportRefusal | null {
    const { min, max } = CHUNK_COORDINATE_RANGE;
    const inRange = rect.x >= min && rect.z >= min &&
      rect.x + rect.columns - 1 <= max && rect.z + rect.rows - 1 <= max;
    if (!inRange) {
      return "out-of-range";
    }

    const added = rect.coords().filter((coord) => !this.#terrain.knows(coord)).length;
    if (this.#terrain.overview.size + added > MAX_TERRAIN_CHUNKS) {
      return "too-many-chunks";
    }

    return this.additionOrder(rect) === null ? "disconnected" : null;
  }
}
