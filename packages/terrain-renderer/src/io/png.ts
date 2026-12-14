// Import Third-party Dependencies
import {
  decodeGrayPng,
  InvalidPngError,
  type GrayImage
} from "@jolly-pixel/image";

// Import Internal Dependencies
import { InvalidImageError } from "./errors/InvalidImageError.ts";

// CONSTANTS
const kMaxSide = 16385;
const kRequirements = `Use a grayscale or color PNG of 8 or 16 bits, up to ${kMaxSide} pixels a side.`;

export async function decodeHeightmapPng(
  bytes: Uint8Array
): Promise<GrayImage> {
  try {
    return await decodeGrayPng(bytes, { maxSide: kMaxSide });
  }
  catch (cause) {
    throw new InvalidImageError(
      cause instanceof InvalidPngError ?
        `${cause.message} ${kRequirements}` :
        "The PNG's image data is corrupt.",
      { cause }
    );
  }
}
