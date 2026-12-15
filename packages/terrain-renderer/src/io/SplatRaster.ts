// Import Third-party Dependencies
import type { GrayImage } from "@jolly-pixel/image";

// Import Internal Dependencies
import type { ChunkContents } from "../terrain/chunk/ChunkContents.ts";
import { SPLAT_TEXELS } from "../terrain/chunk/SplatMap.ts";
import {
  SPLAT_CHANNELS,
  SPLAT_WEIGHT_TOTAL,
  SplatTexels
} from "../terrain/chunk/SplatTexels.ts";
import type { ChunkRect } from "../terrain/grid/ChunkRect.ts";
import { fitGrid } from "./heightmap.ts";

export interface SplatMask {
  readonly slot: number;
  readonly image: GrayImage;
}

export class SplatRaster {
  readonly rect: ChunkRect;
  readonly masks: readonly SplatMask[];

  static async read(
    chunks: AsyncIterable<ChunkContents>,
    rect: ChunkRect
  ): Promise<SplatRaster> {
    const width = rect.columns * SPLAT_TEXELS;
    const height = rect.rows * SPLAT_TEXELS;
    const samples = new Map<number, Uint16Array>();
    for await (const { coord, splat } of chunks) {
      const origin = rect.offsetTo(coord, SPLAT_TEXELS);
      for (let index = 0; index < splat.weights.length; index++) {
        if (splat.weights[index] === 0) {
          continue;
        }

        const slot = splat.indices[index];
        const mask = samples.get(slot) ?? new Uint16Array(width * height);
        samples.set(slot, mask);
        const texel = Math.floor(index / SPLAT_CHANNELS);
        const row = Math.floor(texel / SPLAT_TEXELS);
        mask[(origin.z + row) * width + origin.x + texel % SPLAT_TEXELS] = splat.weights[index];
      }
    }

    return new SplatRaster(
      rect,
      [...samples]
        .sort(([left], [right]) => left - right)
        .map(([slot, mask]) => {
          return { slot, image: { width, height, depth: 8, samples: mask } };
        })
    );
  }

  static fromMasks(
    masks: readonly SplatMask[],
    rect: ChunkRect
  ): SplatRaster {
    const size = {
      width: rect.columns * SPLAT_TEXELS,
      height: rect.rows * SPLAT_TEXELS
    };

    return new SplatRaster(rect, masks.map(({ slot, image }) => {
      const top = image.depth === 16 ? 65535 : 255;
      const samples = fitGrid(
        Float32Array.from(image.samples, (sample) => sample / top * 255),
        image,
        size
      );

      return {
        slot,
        image: { ...size, depth: 8, samples: Uint16Array.from(samples, Math.round) }
      };
    }));
  }

  private constructor(
    rect: ChunkRect,
    masks: readonly SplatMask[]
  ) {
    this.rect = rect;
    this.masks = masks;
  }

  blend(
    { coord, splat }: Pick<ChunkContents, "coord" | "splat">
  ): SplatTexels {
    const origin = this.rect.offsetTo(coord, SPLAT_TEXELS);
    const width = this.rect.columns * SPLAT_TEXELS;
    const indices = splat.indices.slice();
    const weights = splat.weights.slice();
    for (let row = 0; row < SPLAT_TEXELS; row++) {
      for (let column = 0; column < SPLAT_TEXELS; column++) {
        const source = (origin.z + row) * width + origin.x + column;
        const strongest = this.masks
          .map(({ slot, image }) => {
            return { slot, weight: image.samples[source] };
          })
          .filter(({ weight }) => weight > 0)
          .sort((left, right) => right.weight - left.weight)
          .slice(0, SPLAT_CHANNELS);
        if (strongest.length === 0) {
          continue;
        }

        const total = strongest.reduce((sum, { weight }) => sum + weight, 0);
        const scaled = strongest.map(({ weight }) => Math.floor(weight / total * SPLAT_WEIGHT_TOTAL));
        scaled[0] += SPLAT_WEIGHT_TOTAL - scaled.reduce((sum, weight) => sum + weight, 0);
        const offset = (row * SPLAT_TEXELS + column) * SPLAT_CHANNELS;
        for (let channel = 0; channel < SPLAT_CHANNELS; channel++) {
          indices[offset + channel] = strongest[channel]?.slot ?? 0;
          weights[offset + channel] = scaled[channel] ?? 0;
        }
      }
    }

    return new SplatTexels(indices, weights);
  }
}
