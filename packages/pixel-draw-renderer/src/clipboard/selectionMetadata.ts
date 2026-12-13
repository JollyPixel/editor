// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  imageDataToPixels,
  pixelsToImageData
} from "./pixelBytes.ts";
import { filledArray } from "../utils/array.ts";
import {
  decodeBase64,
  encodeBase64
} from "../utils/base64.ts";
import type {
  DecodedRasterImage,
  SelectionClipboardMetadataV1,
  SelectionMaskMetadata,
  SelectionSnapshot
} from "./types.ts";
import type { RGBA8 } from "../types.ts";

// CONSTANTS
const kBase64 = /^[A-Za-z0-9+/]*={0,2}$/;
const kSideSchema = z.int().check(z.gt(0));
const kMetadataSchema = z.object({
  version: z.literal(1),
  rect: z.object({
    x: z.int(),
    y: z.int(),
    width: kSideSchema,
    height: kSideSchema
  }),
  mask: z.discriminatedUnion("encoding", [
    z.object({
      encoding: z.literal("full")
    }),
    z.object({
      encoding: z.literal("bitset"),
      data: z.string()
    })
  ]),
  pixels: z.catch(z.optional(z.string()), undefined)
});

export interface SelectionMetadata {
  mask: boolean[];
  /**
   * `null` when the payload predates the lossless pixel channel.
   */
  pixels: RGBA8[] | null;
}

function encodeMask(
  mask: boolean[]
): SelectionMaskMetadata {
  if (mask.every(Boolean)) {
    return {
      encoding: "full"
    };
  }

  const bytes = new Uint8Array(
    Math.ceil(mask.length / 8)
  );
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) {
      bytes[Math.floor(i / 8)] |= 1 << (i % 8);
    }
  }

  return {
    encoding: "bitset",
    data: encodeBase64(bytes)
  };
}

function encodePixels(
  pixels: RGBA8[]
): string {
  const bytes = new Uint8ClampedArray(pixels.length * 4);
  pixelsToImageData(pixels, bytes);

  return encodeBase64(new Uint8Array(bytes.buffer));
}

function decodeBytes(
  value: string,
  expectedLength: number
): Uint8Array | null {
  if (!kBase64.test(value)) {
    return null;
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(value);
  }
  catch {
    return null;
  }

  return bytes.length === expectedLength ? bytes : null;
}

function decodeMask(
  mask: SelectionMaskMetadata,
  length: number
): boolean[] | null {
  if (mask.encoding === "full") {
    return filledArray(length, true);
  }

  const bytes = decodeBytes(
    mask.data,
    Math.ceil(length / 8)
  );
  if (!bytes) {
    return null;
  }

  const result: boolean[] = [];
  for (let i = 0; i < length; i++) {
    result[i] = (bytes[Math.floor(i / 8)] & (1 << (i % 8))) !== 0;
  }

  return result;
}

function decodePixels(
  value: string | undefined,
  length: number
): RGBA8[] | null {
  if (value === undefined) {
    return null;
  }

  const bytes = decodeBytes(
    value,
    length * 4
  );
  if (!bytes) {
    return null;
  }

  return imageDataToPixels(
    new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  );
}

export function encodeSelectionMetadata(
  snapshot: SelectionSnapshot
): SelectionClipboardMetadataV1 {
  return {
    version: 1,
    rect: {
      ...snapshot.rect
    },
    mask: encodeMask(snapshot.mask),
    pixels: encodePixels(snapshot.pixels)
  };
}

export function decodeSelectionMetadata(
  text: string,
  image: DecodedRasterImage
): SelectionMetadata | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  }
  catch {
    return null;
  }
  const parsed = kMetadataSchema.safeParse(value);
  if (!parsed.success) {
    return null;
  }

  const metadata = parsed.data;
  if (
    metadata.rect.width !== image.width ||
    metadata.rect.height !== image.height
  ) {
    return null;
  }

  const length = image.width * image.height;
  const mask = decodeMask(
    metadata.mask,
    length
  );
  if (!mask) {
    return null;
  }

  return {
    mask,
    pixels: decodePixels(
      metadata.pixels,
      length
    )
  };
}
