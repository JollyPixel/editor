// Import Internal Dependencies
import {
  inflateScanlines,
  readPng
} from "./readPng.ts";
import { COLOR_MODELS } from "./pixels.ts";
import { InvalidPngError } from "./errors/InvalidPngError.ts";
import type {
  DecodePngOptions,
  GrayImage
} from "../types.ts";

// CONSTANTS
const kIndexedColor = 3;

export async function decodeGrayPng(
  data: Uint8Array,
  options: DecodePngOptions = {}
): Promise<GrayImage> {
  const png = readPng(data, options);
  const { width, height, bitDepth, colorType } = png.header;
  if (colorType === kIndexedColor) {
    throw new InvalidPngError("indexed-color images are not supported.");
  }
  if (bitDepth !== 8 && bitDepth !== 16) {
    throw new InvalidPngError(
      `only 8- and 16-bit images are supported, got ${bitDepth}-bit.`
    );
  }

  const bytesPerPixel = COLOR_MODELS[colorType].channels * bitDepth / 8;
  const rows = await inflateScanlines(png, bytesPerPixel);
  const samples = new Uint16Array(width * height);
  if (bitDepth === 16) {
    for (let from = 0, index = 0; index < samples.length; index++, from += bytesPerPixel) {
      samples[index] = (rows[from] << 8) | rows[from + 1];
    }
  }
  else {
    for (let from = 0, index = 0; index < samples.length; index++, from += bytesPerPixel) {
      samples[index] = rows[from];
    }
  }

  return {
    width,
    height,
    depth: bitDepth,
    samples
  };
}
