// Import Third-party Dependencies
import {
  bytesSchema,
  commandVariant
} from "@jolly-pixel/network";
import {
  CHUNK_TIERS,
  ChunkGrid,
  type TerrainManifest
} from "@jolly-pixel/terrain.renderer";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  buildManifestSchema,
  chunkCoordinateSchema,
  cliffSchema,
  materialIdSchema,
  materialPropertiesSchema,
  overviewDetailSchema,
  poiIdSchema,
  pointOfInterestSchema,
  poiPropertiesSchema,
  refinedTierSchema,
  terrainMaterialSchema,
  textureSizeSchema
} from "./TerrainManifest.schema.ts";

// CONSTANTS
export const MAX_PATCH_TILES = 1024;
const kChunkTier = z.literal(CHUNK_TIERS);
const kRefinedTileIndex = z.int().check(z.gte(0), z.lt(ChunkGrid.at(4).tileCount));

export const terrainManifestSchema = buildManifestSchema(
  bytesSchema
) satisfies z.ZodMiniType<TerrainManifest>;

const kTilePatchSchema = z.object({
  x: chunkCoordinateSchema,
  z: chunkCoordinateSchema,
  tile: kRefinedTileIndex,
  tier: refinedTierSchema,
  heights: bytesSchema
});

export const tilePatchesSchema = z.array(kTilePatchSchema).check(
  z.minLength(1),
  z.maxLength(MAX_PATCH_TILES)
);

const kOverviewPatchesSchema = z.array(z.object({
  x: chunkCoordinateSchema,
  z: chunkCoordinateSchema,
  samples: bytesSchema,
  detail: overviewDetailSchema
})).check(
  z.minLength(1),
  z.maxLength(MAX_PATCH_TILES)
);

const kSplatTilePatchSchema = z.object({
  x: chunkCoordinateSchema,
  z: chunkCoordinateSchema,
  tile: z.int().check(z.gte(0), z.lt(ChunkGrid.at(1).tileCount)),
  splat: bytesSchema
});

const kSplatTilePatchesSchema = z.array(kSplatTilePatchSchema).check(
  z.minLength(1),
  z.maxLength(MAX_PATCH_TILES)
);

const kHoleTilePatchSchema = z.object({
  x: chunkCoordinateSchema,
  z: chunkCoordinateSchema,
  tile: kRefinedTileIndex,
  tier: refinedTierSchema,
  holes: bytesSchema
});

const kHoleTilePatchesSchema = z.array(kHoleTilePatchSchema).check(
  z.minLength(1),
  z.maxLength(MAX_PATCH_TILES)
);

export const terrainCommandSchema = z.discriminatedUnion("action", [
  commandVariant("chunk-added", {
    x: chunkCoordinateSchema,
    z: chunkCoordinateSchema,
    heights: bytesSchema,
    splat: z.optional(bytesSchema),
    holes: z.optional(bytesSchema)
  }),
  commandVariant("chunk-removed", {
    x: chunkCoordinateSchema,
    z: chunkCoordinateSchema
  }),
  commandVariant("tier-changed", {
    x: chunkCoordinateSchema,
    z: chunkCoordinateSchema,
    tier: kChunkTier,
    heights: bytesSchema,
    holes: z.optional(bytesSchema)
  }),
  commandVariant("heights-patched", {
    tiles: z.array(kTilePatchSchema).check(z.maxLength(MAX_PATCH_TILES)),
    overviews: z.optional(kOverviewPatchesSchema)
  }),
  commandVariant("splat-patched", {
    tiles: kSplatTilePatchesSchema
  }),
  commandVariant("holes-patched", {
    tiles: kHoleTilePatchesSchema
  }),
  commandVariant("material-added", {
    material: terrainMaterialSchema
  }),
  commandVariant("material-updated", {
    id: materialIdSchema,
    changes: z.partial(materialPropertiesSchema)
  }),
  commandVariant("material-removed", {
    id: materialIdSchema
  }),
  commandVariant("texture-size-changed", {
    size: textureSizeSchema
  }),
  commandVariant("cliff-changed", {
    cliff: cliffSchema
  }),
  commandVariant("poi-added", {
    poi: pointOfInterestSchema
  }),
  commandVariant("poi-updated", {
    id: poiIdSchema,
    changes: z.partial(poiPropertiesSchema)
  }),
  commandVariant("poi-removed", {
    id: poiIdSchema
  })
]);
