// Import Third-party Dependencies
import type { GrayImage } from "@jolly-pixel/image";
import { clamp } from "@jolly-pixel/math";

// CONSTANTS
const kMaxSample = 65535;

export class HeightRange {
  readonly min: number;
  readonly max: number;

  static measure(
    heights: Iterable<number>
  ): HeightRange {
    let min = Infinity;
    let max = -Infinity;
    for (const height of heights) {
      min = Math.min(min, height);
      max = Math.max(max, height);
    }

    return new HeightRange(min, max);
  }

  static union(
    ranges: Iterable<HeightRange | null | undefined>
  ): HeightRange | null {
    let union: HeightRange | null = null;
    for (const range of ranges) {
      if (range !== null && range !== undefined) {
        union = union === null ?
          range :
          new HeightRange(Math.min(union.min, range.min), Math.max(union.max, range.max));
      }
    }

    return union;
  }

  constructor(
    min: number,
    max: number
  ) {
    if (!(min <= max)) {
      throw new RangeError(`A height range needs its lowest height first, got [${min}, ${max}].`);
    }

    this.min = min;
    this.max = max;
  }

  holds(
    heights: Float32Array
  ): boolean {
    const { min, max } = this;
    for (let index = 0; index < heights.length; index++) {
      const height = heights[index];
      if (!(height >= min && height <= max)) {
        return false;
      }
    }

    return true;
  }

  clamp(
    height: number
  ): number {
    return clamp(height, this.min, this.max);
  }

  quantize(
    heights: Float32Array
  ): Uint16Array {
    const span = this.max - this.min;

    return Uint16Array.from(heights, (height) => (span === 0 ?
      0 :
      Math.round((height - this.min) / span * kMaxSample)));
  }

  expand(
    { samples, depth }: GrayImage
  ): Float32Array {
    const top = depth === 16 ? kMaxSample : 255;

    return Float32Array.from(samples, (sample) => this.min + sample / top * (this.max - this.min));
  }

  toString(): string {
    return `[${this.min}, ${this.max}]`;
  }
}

export const HEIGHT_RANGE = new HeightRange(-4096, 4096);
