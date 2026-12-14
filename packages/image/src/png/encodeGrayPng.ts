// Import Internal Dependencies
import { writePng } from "./chunks.ts";
import { writeHeader } from "./header.ts";
import {
  filterScanlines,
  PNG_FILTERS
} from "./filters.ts";
import { deflate } from "./zlib.ts";
import { InvalidPngError } from "./errors/InvalidPngError.ts";
import type {
  EncodePngOptions,
  GrayImage
} from "../types.ts";

// CONSTANTS
const kGrayscale = 0;

export async function encodeGrayPng(
  image: GrayImage,
  options: EncodePngOptions = {}
): Promise<Uint8Array<ArrayBuffer>> {
  const { filter = "adaptive" } = options;
  const { width, height, depth, samples } = image;
  if (depth !== 8 && depth !== 16) {
    throw new InvalidPngError(`depth must be 8 or 16, got ${depth}.`);
  }
  const header = writeHeader({
    width,
    height,
    bitDepth: depth,
    colorType: kGrayscale
  });

  if (samples.length !== width * height) {
    throw new InvalidPngError(
      `expected ${width * height} samples for a ${width}x${height} image, ` +
      `got ${samples.length}.`
    );
  }

  const bytesPerPixel = depth / 8;
  const bytes = new Uint8ClampedArray(samples.length * bytesPerPixel);
  if (depth === 16) {
    for (let index = 0, to = 0; index < samples.length; index++, to += 2) {
      bytes[to] = samples[index] >> 8;
      bytes[to + 1] = samples[index] & 0xFF;
    }
  }
  else {
    const above = samples.find((sample) => sample > 0xFF);
    if (above !== undefined) {
      throw new InvalidPngError(`8-bit samples stop at 255, got ${above}.`);
    }
    bytes.set(samples);
  }

  const compressed = await deflate(
    filterScanlines(
      bytes,
      width,
      height,
      bytesPerPixel,
      PNG_FILTERS[filter]
    )
  );

  return writePng([
    {
      type: "IHDR",
      data: header
    },
    {
      type: "IDAT",
      data: compressed
    }
  ]);
}
