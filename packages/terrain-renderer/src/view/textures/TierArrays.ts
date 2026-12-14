// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import type { ChunkTier } from "../../terrain/grid/chunkTier.ts";
import { apronSize } from "./heightApron.ts";
import { holePyramidSize } from "./holePyramid.ts";

// CONSTANTS
export const MAX_CHUNK_LAYERS = 256;

export type RefinedTier = Exclude<ChunkTier, 1>;

export interface TierArrays {
  readonly heights: THREE.DataArrayTexture;
  readonly holes: THREE.DataArrayTexture;
  readonly heightData: Float32Array;
  readonly holeData: Uint8Array;
}

export function createTierArrays(
  tier: ChunkTier,
  layers: number
): TierArrays {
  const size = apronSize(tier);
  const heightData = new Float32Array(size * size * layers);
  const heights = new THREE.DataArrayTexture(heightData, size, size, layers);
  heights.format = THREE.RedFormat;
  heights.type = THREE.FloatType;
  configureNearest(heights);

  const { width, height, texels } = holePyramidSize(tier);
  const holeData = new Uint8Array(texels * layers);
  const holes = new THREE.DataArrayTexture(holeData, width, height, layers);
  holes.format = THREE.RedFormat;
  holes.type = THREE.UnsignedByteType;
  configureNearest(holes);

  return {
    heights,
    holes,
    heightData,
    holeData
  };
}

export function configureNearest(
  texture: THREE.Texture
): void {
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
}
