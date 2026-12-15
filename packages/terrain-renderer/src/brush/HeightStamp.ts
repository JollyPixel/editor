// Import Internal Dependencies
import { HEIGHT_RANGE } from "../terrain/chunk/HeightRange.ts";
import { TILE_SAMPLES } from "../terrain/grid/ChunkGrid.ts";
import type { TilePatch } from "../terrain/grid/TileCoord.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";
import type { Relief } from "./Relief.ts";
import type {
  BrushFootprint,
  TerrainStamp
} from "./TerrainStamp.ts";

export class HeightStamp implements TerrainStamp<TilePatch> {
  #footprint: BrushFootprint;
  #relief: Relief;

  constructor(
    footprint: BrushFootprint,
    relief: Relief
  ) {
    this.#footprint = footprint;
    this.#relief = relief;
  }

  patches(
    terrain: TerrainReader
  ): TilePatch[] {
    const patches: TilePatch[] = [];
    for (const { chunk, tile } of this.#footprint.area.tiles(terrain)) {
      const heights = chunk.tileHeights(tile.x, tile.z);
      const corner = tile.originSample;
      const spacing = 1 / tile.tier;
      let changed = false;
      for (let index = 0; index < heights.length; index++) {
        const x = corner.x + index % TILE_SAMPLES * spacing;
        const z = corner.z + Math.floor(index / TILE_SAMPLES) * spacing;
        const weight = this.#footprint.weightAt(x, z);
        if (weight <= 0) {
          continue;
        }

        const height = heights[index];
        const delta = this.#relief.delta({ terrain, x, z, spacing, height });
        heights[index] = HEIGHT_RANGE.clamp(height + weight * delta);
        changed ||= heights[index] !== height;
      }
      if (changed) {
        patches.push({ tile, heights });
      }
    }

    return patches;
  }
}
