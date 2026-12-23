// Import Internal Dependencies
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES
} from "../grid/overviewGrid.ts";
import { TILES_PER_CHUNK } from "../grid/TileCoord.ts";
import {
  SPLAT_CHANNELS,
  SplatTexels
} from "./SplatTexels.ts";

// CONSTANTS
export const SPLAT_TEXELS = 128;
export const SPLAT_TEXEL_COUNT = SPLAT_TEXELS * SPLAT_TEXELS;
export const SPLAT_TILE_TEXELS = SPLAT_TEXELS / TILES_PER_CHUNK;
export const SPLAT_TILE_TEXEL_COUNT = SPLAT_TILE_TEXELS * SPLAT_TILE_TEXELS;
const kOverviewTexelSpacing = SPLAT_TEXELS / OVERVIEW_SAMPLES;
const kTileRowLength = SPLAT_TILE_TEXELS * SPLAT_CHANNELS;

export class SplatMap {
  #texels: SplatTexels;

  constructor(
    texels?: SplatTexels
  ) {
    this.#texels = texels === undefined ?
      SplatTexels.uniform(SPLAT_TEXEL_COUNT) :
      copyMap(texels);
  }

  load(
    texels: SplatTexels
  ): void {
    this.#texels = copyMap(texels);
  }

  copy(): SplatTexels {
    return this.#texels.copy();
  }

  tile(
    tileX: number,
    tileZ: number
  ): SplatTexels {
    const { indices, weights } = this.#texels;
    const tileIndices = new Uint8Array(SPLAT_TILE_TEXEL_COUNT * SPLAT_CHANNELS);
    const tileWeights = new Uint8Array(SPLAT_TILE_TEXEL_COUNT * SPLAT_CHANNELS);
    for (let row = 0; row < SPLAT_TILE_TEXELS; row++) {
      const start = this.#tileRowStart(tileX, tileZ, row);
      tileIndices.set(indices.subarray(start, start + kTileRowLength), row * kTileRowLength);
      tileWeights.set(weights.subarray(start, start + kTileRowLength), row * kTileRowLength);
    }

    return new SplatTexels(tileIndices, tileWeights);
  }

  writeTile(
    tileX: number,
    tileZ: number,
    texels: SplatTexels
  ): void {
    if (texels.count !== SPLAT_TILE_TEXEL_COUNT) {
      throw new RangeError(
        `Splat tile ${tileX},${tileZ} needs ${SPLAT_TILE_TEXEL_COUNT} texels, got ${texels.count}.`
      );
    }

    const { indices, weights } = this.#texels;
    for (let row = 0; row < SPLAT_TILE_TEXELS; row++) {
      const start = this.#tileRowStart(tileX, tileZ, row);
      const source = row * kTileRowLength;
      indices.set(texels.indices.subarray(source, source + kTileRowLength), start);
      weights.set(texels.weights.subarray(source, source + kTileRowLength), start);
    }
  }

  dominantSlot(
    texelX: number,
    texelZ: number
  ): number {
    return this.#texels.dominantSlot(texelZ * SPLAT_TEXELS + texelX);
  }

  overviewMaterials(): Uint8Array {
    const materials = new Uint8Array(OVERVIEW_SAMPLE_COUNT);
    for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
      for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
        materials[row * OVERVIEW_SAMPLES + column] = this.dominantSlot(
          column * kOverviewTexelSpacing,
          row * kOverviewTexelSpacing
        );
      }
    }

    return materials;
  }

  #tileRowStart(
    tileX: number,
    tileZ: number,
    row: number
  ): number {
    const texel = (tileZ * SPLAT_TILE_TEXELS + row) * SPLAT_TEXELS + tileX * SPLAT_TILE_TEXELS;

    return texel * SPLAT_CHANNELS;
  }
}

function copyMap(
  texels: SplatTexels
): SplatTexels {
  if (texels.count !== SPLAT_TEXEL_COUNT) {
    throw new RangeError(`A splat map needs ${SPLAT_TEXEL_COUNT} texels, got ${texels.count}.`);
  }

  return texels.copy();
}
