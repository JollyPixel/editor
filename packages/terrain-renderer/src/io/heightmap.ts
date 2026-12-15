// Import Third-party Dependencies
import { lerp } from "@jolly-pixel/math";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  CHUNK_TIERS,
  type ChunkTier
} from "../terrain/grid/ChunkGrid.ts";
import { HEIGHT_RANGE } from "../terrain/chunk/HeightRange.ts";
import type { ChunkRectData } from "../terrain/grid/ChunkRect.ts";

// CONSTANTS
const kHeightSchema = z.number().check(z.gte(HEIGHT_RANGE.min), z.lte(HEIGHT_RANGE.max));
const kSideSchema = z.int().check(z.gt(0));
const kSidecarSchema = z.object({
  min: kHeightSchema,
  max: kHeightSchema,
  width: kSideSchema,
  height: kSideSchema,
  tier: z.literal(CHUNK_TIERS),
  rect: z.object({
    x: z.int(),
    z: z.int(),
    columns: kSideSchema,
    rows: kSideSchema
  })
}).check(z.refine(({ min, max }) => min <= max));

export interface GridSize {
  readonly width: number;
  readonly height: number;
}

export interface HeightmapSidecar extends GridSize {
  readonly min: number;
  readonly max: number;
  readonly tier: ChunkTier;
  readonly rect: ChunkRectData;
}

export function fitGrid(
  source: Float32Array,
  from: GridSize,
  to: GridSize
): Float32Array {
  const stepX = ownedSamples(from.width) / to.width;
  const stepZ = ownedSamples(from.height) / to.height;
  const fitted = new Float32Array(to.width * to.height);
  for (let row = 0; row < to.height; row++) {
    const z = row * stepZ;
    const z0 = Math.floor(z);
    const z1 = Math.min(z0 + 1, from.height - 1);
    for (let column = 0; column < to.width; column++) {
      const x = column * stepX;
      const x0 = Math.floor(x);
      const x1 = Math.min(x0 + 1, from.width - 1);
      const near = lerp(source[z0 * from.width + x0], source[z0 * from.width + x1], x - x0);
      const far = lerp(source[z1 * from.width + x0], source[z1 * from.width + x1], x - x0);
      fitted[row * to.width + column] = lerp(near, far, z - z0);
    }
  }

  return fitted;
}

export function parseHeightmapSidecar(
  text: string
): HeightmapSidecar | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  }
  catch {
    return null;
  }

  const parsed = kSidecarSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
}

function ownedSamples(
  side: number
): number {
  return side % 2 === 1 && side > 1 ? side - 1 : side;
}
