// Import Internal Dependencies
import { writePng } from "./chunks.ts";
import { writeHeader } from "./header.ts";
import {
  filterScanlines,
  PNG_FILTERS
} from "./filters.ts";
import { TRUECOLOR_ALPHA } from "./pixels.ts";
import { deflate } from "./zlib.ts";
import { InvalidPngError } from "./errors/InvalidPngError.ts";
import type {
  DecodedImage,
  EncodePngOptions
} from "../types.ts";

export async function encodePng(
  image: DecodedImage,
  options: EncodePngOptions = {}
): Promise<Uint8Array<ArrayBuffer>> {
  const { filter = "adaptive" } = options;
  const { width, height, data } = image;
  const header = writeHeader({
    width,
    height,
    bitDepth: 8,
    colorType: TRUECOLOR_ALPHA.type
  });

  const expected = width * height * TRUECOLOR_ALPHA.channels;
  if (data.length !== expected) {
    throw new InvalidPngError(
      `expected ${expected} bytes for a ${width}x${height} image, ` +
      `got ${data.length}.`
    );
  }

  const compressed = await deflate(
    filterScanlines(
      data,
      width,
      height,
      TRUECOLOR_ALPHA.channels,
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
