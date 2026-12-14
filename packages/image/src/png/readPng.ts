// Import Internal Dependencies
import {
  concat,
  hasPngSignature,
  readChunks
} from "./chunks.ts";
import {
  readHeader,
  type PngHeader
} from "./header.ts";
import { unfilterScanlines } from "./filters.ts";
import type { PngPalette } from "./pixels.ts";
import { inflate } from "./zlib.ts";
import { InvalidPngError } from "./errors/InvalidPngError.ts";
import type { DecodePngOptions } from "../types.ts";

export interface PngFile {
  readonly header: PngHeader;
  readonly palette: PngPalette;
  readonly idat: Uint8Array<ArrayBuffer>;
}

export function readPng(
  data: Uint8Array,
  options: DecodePngOptions = {}
): PngFile {
  const { maxSide = Infinity } = options;
  if (!hasPngSignature(data)) {
    throw new InvalidPngError("payload is not a PNG.");
  }

  let header: PngHeader | null = null;
  let entries: Uint8Array | null = null;
  let alpha: Uint8Array | null = null;
  const idat: Uint8Array[] = [];

  for (const chunk of readChunks(data)) {
    switch (chunk.type) {
      case "IHDR":
        header = readHeader(chunk.data);
        break;
      case "PLTE":
        entries = chunk.data;
        break;
      case "tRNS":
        alpha = chunk.data;
        break;
      case "IDAT":
        idat.push(chunk.data);
        break;
    }
  }

  if (header === null) {
    throw new InvalidPngError("the image has no IHDR chunk.");
  }
  const { width, height } = header;
  if (width > maxSide || height > maxSide) {
    throw new InvalidPngError(
      `sides stop at ${maxSide} pixels, got ${width}x${height}.`
    );
  }

  return {
    header,
    palette: {
      entries,
      alpha
    },
    idat: concat(idat)
  };
}

export async function inflateScanlines(
  file: PngFile,
  bytesPerPixel: number
): Promise<Uint8Array<ArrayBuffer>> {
  const { header: { width, height }, idat } = file;

  return unfilterScanlines(
    await inflate(idat, height * ((width * bytesPerPixel) + 1)),
    width,
    height,
    bytesPerPixel
  );
}
