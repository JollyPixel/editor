// Import Third-party Dependencies
import type { GrayImage } from "@jolly-pixel/image";

// Import Internal Dependencies
import type { ChunkContents } from "../terrain/chunk/ChunkContents.ts";
import { HeightRange } from "../terrain/chunk/HeightRange.ts";
import type { ChunkCoord } from "../terrain/grid/ChunkCoord.ts";
import {
  ChunkGrid,
  type ChunkTier
} from "../terrain/grid/ChunkGrid.ts";
import type { ChunkRect } from "../terrain/grid/ChunkRect.ts";
import { fitGrid } from "./heightmap.ts";

// CONSTANTS
export const MAX_EXCHANGE_IMAGE_SIDE = 16384;

export class HeightRaster {
  readonly rect: ChunkRect;
  readonly tier: ChunkTier;
  readonly width: number;
  readonly height: number;
  readonly heights: Float32Array;

  static async read(
    chunks: AsyncIterable<ChunkContents>,
    rect: ChunkRect,
    tier: ChunkTier
  ): Promise<HeightRaster | null> {
    const { resolution, sampleCount } = ChunkGrid.at(tier);
    const raster = new HeightRaster(
      rect,
      tier,
      new Float32Array(rect.columns * rect.rows * sampleCount).fill(Infinity)
    );
    for await (const { coord, grid, heights } of chunks) {
      raster.#writeBlock(coord, fitGrid(
        heights,
        { width: grid.resolution, height: grid.resolution },
        { width: resolution, height: resolution }
      ));
    }

    const lowest = raster.heights.reduce((left, right) => Math.min(left, right), Infinity);

    return lowest === Infinity ?
      null :
      new HeightRaster(
        rect,
        tier,
        raster.heights.map((height) => (height === Infinity ? lowest : height))
      );
  }

  static fromImage(
    image: GrayImage,
    range: HeightRange,
    rect: ChunkRect,
    tier: ChunkTier
  ): HeightRaster {
    const { resolution } = ChunkGrid.at(tier);

    return new HeightRaster(rect, tier, fitGrid(
      range.expand(image),
      image,
      { width: rect.columns * resolution, height: rect.rows * resolution }
    ));
  }

  constructor(
    rect: ChunkRect,
    tier: ChunkTier,
    heights: Float32Array
  ) {
    const { resolution } = ChunkGrid.at(tier);
    this.rect = rect;
    this.tier = tier;
    this.width = rect.columns * resolution;
    this.height = rect.rows * resolution;
    if (heights.length !== this.width * this.height) {
      throw new RangeError(
        `A height raster of ${this.width}×${this.height} needs ${this.width * this.height} heights, ` +
        `got ${heights.length}.`
      );
    }

    this.heights = heights;
  }

  get range(): HeightRange {
    return HeightRange.measure(this.heights);
  }

  toImage(
    range: HeightRange
  ): GrayImage {
    return {
      width: this.width,
      height: this.height,
      depth: 16,
      samples: range.quantize(this.heights)
    };
  }

  block(
    coord: ChunkCoord
  ): Float32Array {
    const { resolution, sampleCount } = ChunkGrid.at(this.tier);
    const block = new Float32Array(sampleCount);
    for (let row = 0; row < resolution; row++) {
      const start = this.#rowStart(coord, row);
      block.set(this.heights.subarray(start, start + resolution), row * resolution);
    }

    return block;
  }

  #writeBlock(
    coord: ChunkCoord,
    block: Float32Array
  ): void {
    const { resolution } = ChunkGrid.at(this.tier);
    for (let row = 0; row < resolution; row++) {
      this.heights.set(block.subarray(row * resolution, (row + 1) * resolution), this.#rowStart(coord, row));
    }
  }

  #rowStart(
    coord: ChunkCoord,
    row: number
  ): number {
    const origin = this.rect.offsetTo(coord, ChunkGrid.at(this.tier).resolution);

    return (origin.z + row) * this.width + origin.x;
  }
}
