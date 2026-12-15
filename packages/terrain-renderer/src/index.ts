export {
  CHUNK_SAMPLES,
  ChunkCoord,
  type ChunkKey
} from "./terrain/grid/ChunkCoord.ts";
export {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING,
  OverviewMap,
  isOverviewTile,
  overviewSamples,
  type OverviewChunk,
  type OverviewReader
} from "./terrain/OverviewMap.ts";
export type { SampleBlock } from "./terrain/sampling/SampleBlock.ts";
export {
  CHUNK_TIERS,
  chunkResolution,
  chunkSampleCount,
  isChunkTier,
  tierOfSampleCount,
  type ChunkTier
} from "./terrain/grid/chunkTier.ts";
export { resampleHeights } from "./terrain/chunk/resample.ts";
export {
  HOLE_BYTES,
  HOLE_TILE_BYTES,
  holeBytes,
  HoleMask,
  tierOfHoleBytes
} from "./terrain/chunk/HoleMask.ts";
export {
  dominantSlot,
  isValidSplat,
  SPLAT_CHANNELS,
  SPLAT_TEXEL_COUNT,
  SPLAT_TEXELS,
  SPLAT_TILE_TEXEL_COUNT,
  SPLAT_TILE_TEXELS,
  SPLAT_WEIGHT_TOTAL,
  SplatMap,
  uniformSplat,
  type SplatTexels
} from "./terrain/chunk/SplatMap.ts";
export {
  CHUNK_SAMPLE_COUNT,
  HEIGHT_RANGE,
  isValidHeight,
  TerrainChunk
} from "./terrain/chunk/TerrainChunk.ts";
export type { HeightRange } from "./terrain/chunk/HeightRange.ts";
export {
  Terrain,
  type TerrainReader
} from "./terrain/Terrain.ts";
export {
  TILE_SAMPLE_COUNT,
  TILE_SAMPLES,
  TILES_PER_CHUNK,
  TileCoord,
  tileCount,
  tilesPerSide,
  type TileArea,
  type TileKey,
  type TilePatch
} from "./terrain/grid/TileCoord.ts";
export {
  expandHeights,
  fitGrid,
  measureHeights,
  parseHeightmapSidecar,
  quantizeHeights,
  type ChunkRect,
  type GridSize,
  type HeightmapSidecar
} from "./io/heightmap.ts";
export { InvalidImageError } from "./io/errors/InvalidImageError.ts";
export { decodeHeightmapPng } from "./io/png.ts";
export type { GrayImage } from "@jolly-pixel/image";
export {
  decodeRaw,
  encodeRaw
} from "./io/raw.ts";
export { pointHeight } from "./terrain/sampling/pointHeight.ts";
export { surfaceHeight } from "./terrain/surface/surfaceHeight.ts";
export {
  raycastTerrain,
  type RaycastOptions,
  type TerrainHit,
  type TerrainRay
} from "./terrain/surface/raycast.ts";
export {
  LodRanges,
  type LodRangesOptions
} from "./view/lod/LodRanges.ts";
export type { LodFocusArea } from "./view/lod/LodFocus.ts";
export type {
  NodeBounds,
  SelectedNode
} from "./view/lod/QuadtreeSelection.ts";
export {
  DEFAULT_WALKABLE_SLOPE,
  MAX_WALKABLE_SLOPE,
  TERRAIN_OVERLAYS,
  type TerrainOverlay
} from "./view/shading/terrainNodes.ts";
export {
  splatOverlayColor,
  type SplatColor
} from "./view/shading/splatColors.ts";
export {
  TerrainView,
  type TerrainViewOptions
} from "./view/TerrainView.ts";
export { LOOKUP_SIZE } from "./view/textures/ChunkTextureStore.ts";
export { MAX_CHUNK_LAYERS } from "./view/textures/TierArrays.ts";
export {
  DEFAULT_MATERIAL_TEXTURE_SIZE,
  MATERIAL_MAPS,
  MATERIAL_SLOT_COUNT,
  MATERIAL_TECHNIQUES,
  type MaterialImage,
  type MaterialMap,
  type MaterialSurface,
  type MaterialTechnique,
  type TextureCopier
} from "./view/textures/MaterialTextureStore.ts";
export {
  decodeMaterialImage,
  MaterialTextureLoader,
  type DecodedMaterialImage,
  type MaterialImageSource,
  type MaterialTextureLoaderOptions,
  type MaterialTextureTarget
} from "./view/textures/MaterialTextureLoader.ts";
