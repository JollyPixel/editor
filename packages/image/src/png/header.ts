// Import Internal Dependencies
import { InvalidPngError } from "./errors/InvalidPngError.ts";

// CONSTANTS
const kHeaderSize = 13;
const kMaxDimension = 0xFFFFFFFF;
const kBitDepths = [1, 2, 4, 8, 16] as const;
const kColorTypes = [0, 2, 3, 4, 6] as const;

export type BitDepth = typeof kBitDepths[number];
export type ColorType = typeof kColorTypes[number];

export interface PngHeader {
  readonly width: number;
  readonly height: number;
  readonly bitDepth: BitDepth;
  readonly colorType: ColorType;
}

export function readHeader(
  data: Uint8Array
): PngHeader {
  if (data.length < kHeaderSize) {
    throw new InvalidPngError("the IHDR chunk is truncated.");
  }

  const view = new DataView(
    data.buffer,
    data.byteOffset,
    data.byteLength
  );
  const width = view.getUint32(0);
  const height = view.getUint32(4);
  const bitDepth = kBitDepths.find((depth) => depth === data[8]);
  const colorType = kColorTypes.find((type) => type === data[9]);

  if (width === 0 || height === 0) {
    throw new InvalidPngError(
      `dimensions must be positive, got ${width}x${height}.`
    );
  }
  if (bitDepth === undefined) {
    throw new InvalidPngError(`unknown bit depth ${data[8]}.`);
  }
  if (colorType === undefined) {
    throw new InvalidPngError(`unsupported color type ${data[9]}.`);
  }
  if (data[12] !== 0) {
    throw new InvalidPngError("interlaced images are not supported.");
  }

  return {
    width,
    height,
    bitDepth,
    colorType
  };
}

export function writeHeader(
  header: PngHeader
): Uint8Array {
  const { width, height, bitDepth, colorType } = header;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > kMaxDimension ||
    height > kMaxDimension
  ) {
    throw new InvalidPngError(
      "dimensions must be positive 32-bit integers, " +
      `got ${width}x${height}.`
    );
  }

  const data = new Uint8Array(kHeaderSize);
  const view = new DataView(data.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  data[8] = bitDepth;
  data[9] = colorType;

  return data;
}
