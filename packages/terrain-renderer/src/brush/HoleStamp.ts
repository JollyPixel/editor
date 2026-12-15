// Import Internal Dependencies
import type { HoleTilePatch } from "../terrain/channel/TerrainChannel.ts";
import type { SamplePoint } from "../terrain/grid/ChunkCoord.ts";
import { TILE_SAMPLES } from "../terrain/grid/ChunkGrid.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";
import { GroundRect } from "./GroundRect.ts";
import type { TerrainStamp } from "./TerrainStamp.ts";

// CONSTANTS
export const HOLE_MODES = ["cut", "fill"] as const;

export type HoleMode = typeof HOLE_MODES[number];

export class HoleStamp implements TerrainStamp<HoleTilePatch> {
  #centre: SamplePoint;
  #radius: number;
  #mode: HoleMode;

  constructor(
    centre: SamplePoint,
    radius: number,
    mode: HoleMode
  ) {
    this.#centre = centre;
    this.#radius = radius;
    this.#mode = mode;
  }

  patches(
    terrain: TerrainReader
  ): HoleTilePatch[] {
    const patches: HoleTilePatch[] = [];
    for (const { chunk, tile } of GroundRect.around([this.#centre], this.#radius).tiles(terrain)) {
      const holes = chunk.holes.tile(tile.x, tile.z);
      const corner = tile.originSample;
      let changed = false;
      for (let quad = 0; quad < TILE_SAMPLES * TILE_SAMPLES; quad++) {
        const x = corner.x + (quad % TILE_SAMPLES + 0.5) / tile.tier;
        const z = corner.z + (Math.floor(quad / TILE_SAMPLES) + 0.5) / tile.tier;
        if (Math.hypot(x - this.#centre.x, z - this.#centre.z) > this.#radius) {
          continue;
        }

        const byte = quad >> 3;
        const bit = 1 << (quad & 7);
        const next = this.#mode === "cut" ? holes[byte] | bit : holes[byte] & ~bit;
        changed ||= next !== holes[byte];
        holes[byte] = next;
      }
      if (changed) {
        patches.push({ tile, holes });
      }
    }

    return patches;
  }
}
