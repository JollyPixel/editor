// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settled } from "node:timers/promises";

// Import Internal Dependencies
import { TexturePreview } from "#src/image/TexturePreview.ts";
import { textureFile } from "../fixtures/textureFile.ts";

// CONSTANTS
const kIdentifier = [
  0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A
];

function ktx2File(
  width: number,
  height: number,
  levels: number,
  scheme: number
): Uint8Array {
  const padded = new Uint8Array(56);
  const bytes = padded.subarray(8);
  bytes.set(kIdentifier);
  const view = new DataView(padded.buffer, 8);
  view.setUint32(20, width, true);
  view.setUint32(24, height, true);
  view.setUint32(40, levels, true);
  view.setUint32(44, scheme, true);

  return bytes;
}

function follow(
  path: string,
  bytes: Uint8Array
) {
  const { document, file } = textureFile(path);
  const preview = new TexturePreview(file);
  const statuses: string[] = [];
  preview.subscribe("change", () => statuses.push(preview.view.status));
  document.load(bytes);

  return { document, preview, statuses, release: preview.follow() };
}

describe("TexturePreview", () => {
  test("reads the size, mip levels and supercompression of each KTX2 file, until released", async() => {
    const { document, preview, statuses, release } = follow("sky.ktx2", new Uint8Array());

    for (const [width, height, stored, scheme, levels, compression] of [
      [512, 256, 10, 1, 10, "BasisLZ"],
      [4, 4, 0, 0, 1, "None"],
      [64, 32, 1, 2, 1, "Zstandard"],
      [64, 32, 1, 9, 1, "Scheme 9"]
    ] as const) {
      document.load(ktx2File(width, height, stored, scheme));
      await settled();

      const { view } = preview;
      assert.ok(view.status === "header", compression);
      assert.deepEqual({ ...view.header }, {
        width,
        height,
        levels,
        compression
      });
    }

    release();
    document.load(ktx2File(8, 8, 1, 0));
    await settled();
    assert.deepEqual(statuses, [
      "empty",
      "loading", "header",
      "loading", "header",
      "loading", "header",
      "loading", "header",
      "empty"
    ]);
  });

  test("reports a file that is not KTX2", async() => {
    const ktx1 = ktx2File(4, 4, 1, 0);
    ktx1.set([0x31, 0x31], 5);

    for (const bytes of [ktx1, new Uint8Array(kIdentifier)]) {
      const { preview } = follow("sky.ktx2", bytes);
      await settled();

      assert.deepEqual(preview.view, {
        status: "failed",
        error: "The file is not a KTX2 texture."
      });
    }
  });

  test("keeps a picture until the next one is decoded, and revokes every URL it drops", async(t) => {
    const types: string[] = [];
    const revoked: string[] = [];
    const decode = t.mock.fn(async(_src: string) => void 0);
    t.mock.method(URL, "createObjectURL", (blob: Blob) => `blob:${types.push(blob.type)}`);
    t.mock.method(URL, "revokeObjectURL", (url: string) => revoked.push(url));
    Object.assign(globalThis, {
      Image: class {
        src = "";
        naturalWidth = 16;
        naturalHeight = 8;
        decode = () => decode(this.src);
      }
    });
    t.after(() => Reflect.deleteProperty(globalThis, "Image"));

    const { document, preview, statuses, release } = follow("sky.png", new Uint8Array([1]));
    document.load(new Uint8Array([2]));
    await settled();
    assert.deepEqual(preview.picture, {
      url: "blob:2",
      width: 16,
      height: 8
    });
    assert.deepEqual(revoked, ["blob:1"]);
    assert.deepEqual(decode.mock.calls[1].arguments, ["blob:2"]);
    assert.deepEqual(types, ["image/png", "image/png"]);

    document.load(new Uint8Array([3]));
    await settled();
    assert.deepEqual(statuses, ["loading", "loading", "ready", "ready"]);

    decode.mock.mockImplementationOnce(() => Promise.reject(new Error("corrupt")));
    document.load(new Uint8Array([4]));
    await settled();
    assert.deepEqual(preview.view, {
      status: "failed",
      error: "The browser could not decode this image."
    });

    document.load(new Uint8Array([5]));
    release();
    await settled();
    assert.equal(preview.view.status, "empty");
    assert.deepEqual(revoked, ["blob:1", "blob:2", "blob:4", "blob:3", "blob:5"]);
  });
});
