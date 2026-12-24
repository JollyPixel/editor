// Import Node.js Dependencies
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { crc32, deflateSync } from "node:zlib";

// CONSTANTS
const kSignature = Buffer.from([
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
]);
export const FRAGILE_PIXELS = [
  200, 100, 50, 3,
  0, 0, 0, 0
];

export function chunk(
  type: string,
  data: Buffer
): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);

  return Buffer.concat([
    length,
    Buffer.from(type, "ascii"),
    data,
    Buffer.alloc(4)
  ]);
}

export function header(
  width: number,
  height: number,
  colorType: number,
  options: { bitDepth?: number; interlace?: number; } = {}
): Buffer {
  const { bitDepth = 8, interlace = 0 } = options;
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = bitDepth;
  data[9] = colorType;
  data[12] = interlace;

  return chunk("IHDR", data);
}

export function idat(
  scanlines: readonly number[]
): Buffer {
  return chunk("IDAT", deflateSync(Buffer.from(scanlines)));
}

export function png(
  ...chunks: Buffer[]
): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(Buffer.concat([
    kSignature,
    ...chunks,
    chunk("IEND", Buffer.alloc(0))
  ]));
}

export function parsePng(
  bytes: Uint8Array
): [type: string, data: Buffer][] {
  const buffer = Buffer.from(bytes);
  assert.deepEqual(buffer.subarray(0, 8), kSignature);

  const chunks: [string, Buffer][] = [];
  for (let offset = 8; offset < buffer.length;) {
    const end = offset + 8 + buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    assert.equal(
      buffer.readUInt32BE(end),
      crc32(buffer.subarray(offset + 4, end)),
      `${type} CRC`
    );
    chunks.push([type, buffer.subarray(offset + 8, end)]);
    offset = end + 4;
  }

  return chunks;
}

export async function rejectsPng(
  action: () => Promise<unknown>,
  message: RegExp
): Promise<void> {
  await assert.rejects(action, {
    name: "InvalidPngError",
    message
  });
}
