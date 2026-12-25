// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";
import { createPixelArtFile, encodePngPixels } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  BLOCKSET_FILE,
  BLOCKSET_FILE_VERSION,
  BLOCKSET_KIND,
  blocksetFileFromPng,
  createBlocksetFile,
  encodeBlocksetFile
} from "#src/index.ts";
import { createBlocksetAsset } from "#src/asset/blocksetAssets.ts";
import { makeBlockDef } from "../helpers/blocks.ts";

async function opaquePng(
  width: number,
  height: number
): Promise<Uint8Array> {
  const { data } = await encodePngPixels(
    new Uint8ClampedArray(width * height * 4).fill(255),
    { x: width, y: height }
  );

  return data;
}

describe("createBlocksetFile", () => {
  test("defaults to a blank 8 by 8 tile grid at tile size 32", () => {
    const { pixels, ...document } = createBlocksetFile();

    assert.deepEqual(pixels.size, { x: 256, y: 256 });
    assert.partialDeepStrictEqual(document, {
      version: BLOCKSET_FILE_VERSION,
      tileSize: 32,
      blocks: [],
      materialGroups: []
    });
  });

  test("keeps the given pixels and strips blockset ids from block tiles", () => {
    const pixels = createPixelArtFile({ x: 16, y: 8 });
    const file = createBlocksetFile({
      tileSize: 8,
      pixels,
      blocks: [
        makeBlockDef(2, "cube", { defaultTexture: { col: 1, row: 0, blocksetId: "elsewhere" } })
      ],
      materialGroups: [{ id: "gold", metalness: 1 }]
    });

    assert.equal(file.pixels, pixels);
    assert.deepEqual(file.blocks[0].defaultTexture, { col: 1, row: 0 });
    assert.partialDeepStrictEqual(file.materialGroups, [{ id: "gold", metalness: 1 }]);
  });
});

test("blocksetFileFromPng wraps the image with one cube per tile, row-major, up to the limit", async() => {
  const png = await opaquePng(32, 16);
  const file = await blocksetFileFromPng(png, { tileSize: 8 });
  const capped = await blocksetFileFromPng(png, { tileSize: 8, blockLimit: 3 });

  assert.deepEqual(file.pixels.size, { x: 32, y: 16 });
  assert.equal(file.blocks.length, 8);
  assert.deepEqual(
    file.blocks.slice(3, 6).map(({ id, defaultTexture }) => [id, defaultTexture?.col, defaultTexture?.row]),
    [[4, 3, 0], [5, 0, 1], [6, 1, 1]]
  );
  assert.deepEqual(capped.blocks.map(({ id }) => id), [1, 2, 3]);
});

test("BLOCKSET_FILE rejects anything but a valid blockset", () => {
  const valid = createBlocksetFile({ tileSize: 8, size: { x: 8, y: 8 } });
  const broken = [
    { version: 2 },
    { tileSize: 0 },
    { pixels: { size: { x: 1, y: 1 } } },
    { blocks: {} },
    { blocks: [makeBlockDef(0x10000, "cube")] },
    { blocks: [{ ...makeBlockDef(1, "cube"), shapeId: 3 }] },
    { blocks: [makeBlockDef(1, "cube", { alphaCutoff: 2 })] },
    { materialGroups: null }
  ].map((fields) => JSON.stringify({ ...valid, ...fields }));

  for (const text of ["{", ...broken]) {
    assert.throws(
      () => BLOCKSET_FILE.decode(new TextEncoder().encode(text)),
      InvalidAssetFileError,
      text
    );
  }
  assert.deepEqual(BLOCKSET_FILE.decode(encodeBlocksetFile(valid)), valid);
});

test("createBlocksetAsset stores the encoded file, suffixing its path on conflict", async() => {
  const calls: unknown[][] = [];
  const file = await blocksetFileFromPng(await opaquePng(16, 16), { tileSize: 8 });

  const assetId = await createBlocksetAsset({
    async create(...call) {
      calls.push(call);

      return "asset-2";
    }
  }, "textures/stone.blockset.json", file);

  assert.equal(assetId, "asset-2");
  assert.equal(calls.length, 1);
  const [path, content, options] = calls[0];
  assert.equal(path, "textures/stone.blockset.json");
  assert.deepEqual(BLOCKSET_FILE.decode(content as Uint8Array), file);
  assert.deepEqual(options, { kind: BLOCKSET_KIND, onConflict: "suffix" });
});
