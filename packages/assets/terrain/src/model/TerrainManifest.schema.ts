// Import Third-party Dependencies
import {
  CHUNK_COORDINATE_RANGE,
  CLIFF_ANGLE_RANGE,
  MATERIAL_SLOT_COUNT,
  MAX_POINTS_OF_INTEREST,
  MAX_TERRAIN_CHUNKS,
  MAX_TERRAIN_MATERIALS,
  POI_LOD_BIAS,
  POI_MIN_LEVEL,
  POI_PRIORITY,
  TERRAIN_TEXTURE_SIZES,
  type PointOfInterestProperties,
  type TerrainCliff,
  type TerrainMaterialProperties
} from "@jolly-pixel/terrain.renderer";
import * as z from "zod/mini";

// CONSTANTS
const kMaterialMap = z.nullable(z.object({
  id: z.string().check(z.minLength(1)),
  kind: z.string().check(z.minLength(1))
}));

export const chunkCoordinateSchema = z.int().check(
  z.gte(CHUNK_COORDINATE_RANGE.min),
  z.lte(CHUNK_COORDINATE_RANGE.max)
);
export const refinedTierSchema = z.optional(z.literal([2, 4]));
export const overviewDetailSchema = z.optional(z.tuple([
  z.number().check(z.gte(0)),
  z.number().check(z.gte(0), z.lte(180))
]));
export const textureSizeSchema = z.literal(TERRAIN_TEXTURE_SIZES);
export const cliffSchema = z.object({
  material: z.nullable(z.string().check(z.minLength(1), z.maxLength(64))),
  angle: z.number().check(z.gte(CLIFF_ANGLE_RANGE.min), z.lte(CLIFF_ANGLE_RANGE.max))
}) satisfies z.ZodMiniType<TerrainCliff>;
export const materialIdSchema = z.string().check(z.minLength(1), z.maxLength(64));
export const poiIdSchema = z.string().check(z.minLength(1), z.maxLength(64));

export const materialPropertiesSchema = z.object({
  name: z.string().check(z.maxLength(64)),
  albedo: kMaterialMap,
  normal: kMaterialMap,
  orm: kMaterialMap,
  height: kMaterialMap,
  tiling: z.number().check(z.gt(0), z.lte(1024)),
  stochastic: z.boolean(),
  heightBlend: z.boolean(),
  displacementScale: z.number().check(z.gte(0))
}) satisfies z.ZodMiniType<TerrainMaterialProperties>;

export const terrainMaterialSchema = z.extend(materialPropertiesSchema, {
  id: materialIdSchema,
  slot: z.int().check(z.gte(0), z.lt(MATERIAL_SLOT_COUNT))
});

export const poiPropertiesSchema = z.object({
  name: z.string().check(z.maxLength(64)),
  lodBias: z.number().check(z.gte(POI_LOD_BIAS.min), z.lte(POI_LOD_BIAS.max)),
  minLevel: z.int().check(z.gte(POI_MIN_LEVEL.min), z.lte(POI_MIN_LEVEL.max)),
  priority: z.int().check(z.gte(POI_PRIORITY.min), z.lte(POI_PRIORITY.max)),
  chunks: z.array(z.object({ x: chunkCoordinateSchema, z: chunkCoordinateSchema }))
    .check(z.maxLength(MAX_TERRAIN_CHUNKS))
}) satisfies z.ZodMiniType<PointOfInterestProperties>;

export const pointOfInterestSchema = z.extend(poiPropertiesSchema, {
  id: poiIdSchema
});

export function buildManifestSchema<
  TData extends z.ZodMiniType
>(
  data: TData
) {
  return z.object({
    chunks: z.array(z.object({
      x: chunkCoordinateSchema,
      z: chunkCoordinateSchema,
      overview: z.optional(data),
      materials: z.optional(data),
      detail: overviewDetailSchema,
      heights: z.optional(data),
      splat: z.optional(data),
      holes: z.optional(data),
      hasHoles: z.optional(z.literal(true)),
      tier: refinedTierSchema
    })),
    materials: z.optional(
      z.array(terrainMaterialSchema).check(z.maxLength(MAX_TERRAIN_MATERIALS))
    ),
    textureSize: z.optional(textureSizeSchema),
    cliff: z.optional(cliffSchema),
    pointsOfInterest: z.optional(
      z.array(pointOfInterestSchema).check(z.maxLength(MAX_POINTS_OF_INTEREST))
    )
  });
}
