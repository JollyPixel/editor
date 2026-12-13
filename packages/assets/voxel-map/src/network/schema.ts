// Import Third-party Dependencies
import { MAX_TILE_SIZE } from "@jolly-pixel/voxel.renderer";
import * as z from "zod/mini";

export const tileSizeSchema = z.int().check(
  z.minimum(1),
  z.maximum(MAX_TILE_SIZE)
);

export const anyObjectSchema = z.record(z.string(), z.unknown());
