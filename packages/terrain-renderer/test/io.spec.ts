// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  crc32,
  deflateSync
} from "node:zlib";

// Import Internal Dependencies
import {
  decodeHeightmapPng,
  decodeRaw,
  encodeRaw,
  InvalidImageError,
  parseHeightmapSidecar
} from "#src/index.ts";
import { fitGrid } from "#src/io/heightmap.ts";

function pngChunk(
  type: string,
  content: Uint8Array
): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), content]);
  const framed = Buffer.alloc(body.length + 8);
  framed.writeUInt32BE(content.length, 0);
  body.copy(framed, 4);
  framed.writeUInt32BE(crc32(body), framed.length - 4);

  return framed;
}

function grayPng(
  width: number,
  data: Uint8Array = deflateSync(Buffer.alloc(width + 1))
): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", data),
    pngChunk("IEND", new Uint8Array(0))
  ]);
}

describe("fitGrid", () => {
  test("keeps a same size, drops an odd size's closing row and column, interpolates when enlarging", () => {
    const row = { width: 4, height: 1 };
    const cases = [
      [[0, 1, 2, 3], row, row, [0, 1, 2, 3]],
      [[0, 1, 2, 3, 4, 5, 6, 7, 8], { width: 3, height: 3 }, { width: 2, height: 2 }, [0, 1, 3, 4]],
      [[0, 1, 2, 3], row, { width: 8, height: 1 }, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3]]
    ] as const;
    for (const [source, from, to, expected] of cases) {
      assert.deepEqual([...fitGrid(Float32Array.from(source), from, to)], expected);
    }
  });
});

describe("RAW codec", () => {
  test("stores 16-bit samples little-endian and reads back a square, or the size its sidecar gives", () => {
    const samples = Uint16Array.of(0x0102, 0x0304, 0x0506, 0x0708);
    const bytes = encodeRaw({ width: 2, height: 2, depth: 16, samples });

    assert.deepEqual([...bytes.subarray(0, 2)], [0x02, 0x01]);
    assert.deepEqual(decodeRaw(bytes), { width: 2, height: 2, depth: 16, samples });
    assert.deepEqual(decodeRaw(bytes.subarray(2), { width: 3, height: 1 }).samples, samples.slice(1));
  });

  test("refuses a size the bytes do not fill", () => {
    assert.throws(() => decodeRaw(new Uint8Array(6)), InvalidImageError);
    assert.throws(() => decodeRaw(new Uint8Array(8), { width: 3, height: 1 }), InvalidImageError);
  });
});

describe("parseHeightmapSidecar", () => {
  test("reads back what export writes and refuses anything else", () => {
    const rect = { x: -1, z: 0, columns: 2, rows: 1 };
    const sidecar = { min: -4, max: 90, width: 128, height: 64, tier: 1, rect };
    assert.deepEqual(parseHeightmapSidecar(JSON.stringify(sidecar)), sidecar);

    const damaged = [{ tier: 3 }, { min: 91 }, { max: 5000 }, { width: 0 }, { rect: { ...rect, columns: 0 } }]
      .map((part) => JSON.stringify({ ...sidecar, ...part }));
    for (const text of ["not json", "null", ...damaged]) {
      assert.equal(parseHeightmapSidecar(text), null, text);
    }
  });
});

describe("decodeHeightmapPng", () => {
  test("reads a heightmap up to 16385 pixels wide", async() => {
    const { width, height, depth } = await decodeHeightmapPng(grayPng(16385));

    assert.deepEqual([width, height, depth], [16385, 1, 8]);
  });

  test("names what a heightmap PNG must be when it refuses one, and corrupt data apart", async() => {
    const requirements = /^Invalid PNG: .+ grayscale or color PNG of 8 or 16 bits, up to 16385 pixels/;
    const cases: [Uint8Array, RegExp][] = [
      [new Uint8Array(32), requirements],
      [grayPng(16386), requirements],
      [grayPng(1, Uint8Array.of(1, 2, 3)), /^The PNG's image data is corrupt\.$/]
    ];
    for (const [bytes, message] of cases) {
      await assert.rejects(decodeHeightmapPng(bytes), { name: "InvalidImageError", message });
    }
  });
});
