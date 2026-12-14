// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import { materialSurfaceSchema } from "../model/materials/MaterialSurface.ts";
import {
  blockShapeSchema,
  blockTransformSchema,
  vector3Schema
} from "../model/VoxelModel.schema.ts";

export const blockSpecSchema = z.object({
  name: z.string(),
  shape: z.optional(blockShapeSchema.check(z.describe("Default box."))),
  transform: z.optional(z.partial(blockTransformSchema).check(z.describe(
    "Relative to the parent node, y is up. rotation is in degrees, size in " +
    "voxels. Missing fields: position and rotation 0, size and scale 1, " +
    "pivotOffset at the shape's center of mass (a cone's sits a quarter of its " +
    "height above its base)."
  ))),
  material: z.optional(z.string().check(z.describe("A material name or id.")))
});

export const materialSpecSchema = z.object({
  name: z.string(),
  surface: z.optional(z.partial(materialSurfaceSchema).check(z.describe(
    "color and emissive as lowercase hex, such as \"#ff8800\". Default: " +
    "white, opaque, fully rough, not metallic, no glow."
  )))
});

export const addBlocksInputSchema = z.object({
  parent: z.optional(z.nullable(z.string()).check(
    z.describe("The node name or id to add under. Default: the root.")
  )),
  blocks: z.array(blockSpecSchema)
});

export const addMaterialsInputSchema = z.object({
  materials: z.array(materialSpecSchema)
});

export const blockResizeSchema = z.object({
  block: z.string().check(z.describe("A block name or id.")),
  size: vector3Schema.check(z.describe("In voxels, y is up."))
});

export const resizeBlocksInputSchema = z.object({
  blocks: z.array(blockResizeSchema)
});

export type BlockSpec = z.output<typeof blockSpecSchema>;

export type MaterialSpec = z.output<typeof materialSpecSchema>;

export type AddBlocksInput = z.output<typeof addBlocksInputSchema>;

export type AddMaterialsInput = z.output<typeof addMaterialsInputSchema>;

export type BlockResize = z.output<typeof blockResizeSchema>;

export type ResizeBlocksInput = z.output<typeof resizeBlocksInputSchema>;
