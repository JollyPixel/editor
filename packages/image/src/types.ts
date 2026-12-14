// Import Internal Dependencies
import type { PngFilter } from "./png/filters.ts";

export interface DecodedImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export type GrayDepth = 8 | 16;

export interface GrayImage {
  readonly width: number;
  readonly height: number;
  readonly depth: GrayDepth;
  readonly samples: Uint16Array;
}

export interface DecodePngOptions {
  maxSide?: number;
}

export interface EncodePngOptions {
  filter?: PngFilter;
}
