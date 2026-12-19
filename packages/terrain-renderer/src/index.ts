export {
  CHUNK_SAMPLES,
  ChunkCoord,
  type ChunkKey,
  type SamplePoint
} from "./terrain/grid/ChunkCoord.ts";
export {
  ChunkRect,
  type ChunkRectData
} from "./terrain/grid/ChunkRect.ts";
export {
  isOverviewTile,
  OVERVIEW_SAMPLE_COUNT
} from "./terrain/grid/overviewGrid.ts";
export {
  chunkOverview,
  OverviewMap,
  type OverviewChunk,
  type OverviewDetail,
  type OverviewReader
} from "./terrain/OverviewMap.ts";
export {
  decodeOverviewDetail,
  encodeOverviewDetail,
  type EncodedOverviewDetail
} from "./terrain/overviewDetailEntry.ts";
export type { SampleBlock } from "./terrain/sampling/SampleBlock.ts";
export {
  CHUNK_TIERS,
  ChunkGrid,
  TILE_SAMPLES,
  type ChunkTier
} from "./terrain/grid/ChunkGrid.ts";
export {
  CHUNK_CHANNELS,
  TERRAIN_CHANNELS
} from "./terrain/channel/channels.ts";
export {
  decodeHeightBytes,
  encodeHeightBytes
} from "./terrain/channel/heights.ts";
export type {
  ChannelPatch,
  ChannelPatches,
  ChunkChannel,
  HoleTilePatch,
  SplatTilePatch,
  TerrainChannel
} from "./terrain/channel/TerrainChannel.ts";
export {
  ChunkContents,
  type ChunkBytes,
  type ChunkParts,
  type EncodedChunk
} from "./terrain/chunk/ChunkContents.ts";
export { resampleHeights } from "./terrain/chunk/resample.ts";
export {
  HOLE_BYTES,
  HOLE_TILE_BYTES
} from "./terrain/chunk/HoleMask.ts";
export {
  SPLAT_TEXEL_COUNT,
  SPLAT_TEXELS,
  SPLAT_TILE_TEXEL_COUNT,
  SplatMap
} from "./terrain/chunk/SplatMap.ts";
export * from "./terrain/chunk/SplatTexels.ts";
export {
  CHUNK_SAMPLE_COUNT,
  TerrainChunk
} from "./terrain/chunk/TerrainChunk.ts";
export * from "./terrain/chunk/HeightRange.ts";
export {
  Terrain,
  type TerrainReader
} from "./terrain/Terrain.ts";
export {
  TILE_SAMPLE_COUNT,
  TILES_PER_CHUNK,
  TileCoord,
  type TileArea,
  type TileKey,
  type TilePatch
} from "./terrain/grid/TileCoord.ts";
export type {
  TerrainChanges,
  TerrainEvents
} from "./terrain/TerrainEvents.ts";
export * from "./terrain/ChunkPlacement.ts";
export {
  CLIFF_ANGLE_RANGE,
  DEFAULT_MATERIAL_PROPERTIES,
  DEFAULT_MATERIAL_TEXTURE_SIZE,
  DEFAULT_TERRAIN_CLIFF,
  GROUND_MATERIAL,
  changedMaterialFields,
  isCliffAngle,
  sameCliff,
  MATERIAL_MAPS,
  MATERIAL_SLOT_COUNT,
  MATERIAL_TECHNIQUES,
  MAX_TERRAIN_MATERIALS,
  TERRAIN_MATERIAL_FIELDS,
  TERRAIN_TEXTURE_SIZES,
  type MaterialMap,
  type MaterialSurface,
  type MaterialTechnique,
  type TerrainCliff,
  type TerrainMaterialChanges,
  type TerrainMaterialData,
  type TerrainMaterialField,
  type TerrainMaterialMap,
  type TerrainMaterialProperties,
  type TerrainMaterialsReader,
  type TerrainTextureSize
} from "./model/TerrainMaterials.ts";
export {
  changedPoiFields,
  DEFAULT_POI_PROPERTIES,
  MAX_POINTS_OF_INTEREST,
  POI_FIELDS,
  POI_LOD_BIAS,
  POI_MIN_LEVEL,
  POI_PRIORITY,
  type PointOfInterestChanges,
  type PointOfInterestChunk,
  type PointOfInterestData,
  type PointOfInterestField,
  type PointOfInterestProperties,
  type TerrainPointsOfInterestReader
} from "./model/TerrainPointsOfInterest.ts";
export {
  TerrainModel,
  type TerrainModelReader
} from "./model/TerrainModel.ts";
export {
  loadTerrainManifest,
  loadTerrainSnapshot,
  terrainManifest,
  terrainSnapshot,
  type ChunkEntry,
  type TerrainManifest
} from "./model/TerrainManifest.ts";
export { InvalidTerrainEntryError } from "./model/errors/InvalidTerrainEntryError.ts";
export {
  STREAM_CORE_RADIUS,
  STREAM_RADIUS,
  TerrainStream,
  type ChunkSource,
  type DetailThresholds
} from "./stream/TerrainStream.ts";
export * from "./brush/BrushDisc.ts";
export * from "./brush/BrushShape.ts";
export * from "./brush/Falloff.ts";
export * from "./brush/FlattenRelief.ts";
export * from "./brush/HeightStamp.ts";
export * from "./brush/HoleStamp.ts";
export * from "./brush/PaintStamp.ts";
export * from "./brush/RaiseRelief.ts";
export * from "./brush/Ramp.ts";
export * from "./brush/Relief.ts";
export * from "./brush/SmoothRelief.ts";
export * from "./brush/TerraceRelief.ts";
export * from "./brush/TerrainStamp.ts";
export {
  HeightRaster,
  MAX_EXCHANGE_IMAGE_SIDE
} from "./io/HeightRaster.ts";
export * from "./io/SplatRaster.ts";
export {
  parseHeightmapSidecar,
  type HeightmapSidecar
} from "./io/heightmap.ts";
export { InvalidImageError } from "./io/errors/InvalidImageError.ts";
export { decodeHeightmapPng } from "./io/png.ts";
export type { GrayImage } from "@jolly-pixel/image";
export {
  decodeRaw,
  encodeRaw
} from "./io/raw.ts";
export { surfaceHeight } from "./terrain/surface/surfaceHeight.ts";
export {
  raycastTerrain,
  type RaycastOptions,
  type TerrainHit,
  type TerrainRay
} from "./terrain/surface/raycast.ts";
export {
  TerrainCollider,
  type TerrainColliderOptions
} from "./view/collision/TerrainCollider.ts";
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
  type CliffSurface,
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
export type {
  MaterialImage,
  TextureCopier
} from "./view/textures/MaterialTextureStore.ts";
export {
  MaterialTextureLoader,
  type DecodedMaterialImage,
  type MaterialImageSource,
  type MaterialTextureLoaderOptions,
  type MaterialTextureTarget
} from "./view/textures/MaterialTextureLoader.ts";
