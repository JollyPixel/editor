// Import Internal Dependencies
import type { SplatTilePatch } from "../terrain/channel/TerrainChannel.ts";
import {
  SPLAT_TEXELS,
  SPLAT_TILE_TEXEL_COUNT,
  SPLAT_TILE_TEXELS
} from "../terrain/chunk/SplatMap.ts";
import { CHUNK_SAMPLES } from "../terrain/grid/ChunkCoord.ts";
import type { TerrainReader } from "../terrain/Terrain.ts";
import type {
  BrushFootprint,
  TerrainStamp
} from "./TerrainStamp.ts";

// CONSTANTS
const kTexelSize = CHUNK_SAMPLES / SPLAT_TEXELS;

export class PaintStamp implements TerrainStamp<SplatTilePatch> {
  #footprint: BrushFootprint;
  #slot: number;

  constructor(
    footprint: BrushFootprint,
    slot: number
  ) {
    this.#footprint = footprint;
    this.#slot = slot;
  }

  patches(
    terrain: TerrainReader
  ): SplatTilePatch[] {
    const patches: SplatTilePatch[] = [];
    for (const { chunk, tile } of this.#footprint.area.tiles(terrain, 1)) {
      const splat = chunk.splat.tile(tile.x, tile.z);
      const corner = tile.originSample;
      let touched = false;
      for (let texel = 0; texel < SPLAT_TILE_TEXEL_COUNT; texel++) {
        const amount = this.#footprint.weightAt(
          corner.x + (texel % SPLAT_TILE_TEXELS + 0.5) * kTexelSize,
          corner.z + (Math.floor(texel / SPLAT_TILE_TEXELS) + 0.5) * kTexelSize
        );
        if (amount > 0) {
          splat.blend(texel, this.#slot, Math.min(amount, 1));
          touched = true;
        }
      }
      if (touched) {
        patches.push({ tile, splat });
      }
    }

    return patches;
  }
}
