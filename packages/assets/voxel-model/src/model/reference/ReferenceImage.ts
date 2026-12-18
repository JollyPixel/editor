// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import * as z from "zod/mini";

// CONSTANTS
export const REFERENCE_IMAGE_LIMITS = Object.freeze({
  height: { min: 1, max: 400 },
  offset: { min: -200, max: 200 },
  opacity: { min: 0.05, max: 1 }
});
const { height, offset, opacity } = REFERENCE_IMAGE_LIMITS;
const kOffsetSchema = z.number().check(
  z.minimum(offset.min),
  z.maximum(offset.max)
);

export const referenceImageSchema = z.object({
  id: z.string(),
  kind: z.string(),
  shown: z.boolean(),
  height: z.number().check(
    z.minimum(height.min),
    z.maximum(height.max)
  ),
  x: kOffsetSchema,
  y: kOffsetSchema,
  opacity: z.number().check(
    z.minimum(opacity.min),
    z.maximum(opacity.max)
  )
});

export type ReferenceImageJSON = z.infer<typeof referenceImageSchema>;

export const REFERENCE_IMAGE_DEFAULTS: Readonly<
  Omit<ReferenceImageJSON, keyof AssetReferenceData>
> = Object.freeze({
  shown: true,
  height: 100,
  x: 0,
  y: 0,
  opacity: 0.5
});
