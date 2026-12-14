// Import Internal Dependencies
import {
  inflateScanlines,
  readPng
} from "./readPng.ts";
import { COLOR_MODELS } from "./pixels.ts";
import { InvalidPngError } from "./errors/InvalidPngError.ts";
import type {
  DecodedImage,
  DecodePngOptions
} from "../types.ts";

export async function decodePng(
  data: Uint8Array,
  options: DecodePngOptions = {}
): Promise<DecodedImage> {
  const png = readPng(data, options);
  const { width, height, bitDepth, colorType } = png.header;
  if (bitDepth !== 8) {
    throw new InvalidPngError(
      `only 8-bit images are supported, got ${bitDepth}-bit.`
    );
  }

  const color = COLOR_MODELS[colorType];

  return {
    width,
    height,
    data: color.toRGBA(
      await inflateScanlines(png, color.channels),
      png.palette
    )
  };
}
