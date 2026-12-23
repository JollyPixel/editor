// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SelectionClipboard,
  type SelectionClipboardOptions
} from "#src/clipboard/SelectionClipboard.ts";
import {
  encodeSelectionMetadata
} from "#src/clipboard/selectionMetadata.ts";
import {
  JOLLYPIXEL_CLIPBOARD_TYPE,
  type DecodedRasterImage,
  type SelectionSnapshot
} from "#src/clipboard/types.ts";

// CONSTANTS
const kSnapshot: SelectionSnapshot = {
  rect: { x: -2, y: 4, width: 2, height: 1 },
  pixels: [
    { r: 1, g: 2, b: 3, a: 4 },
    { r: 5, g: 6, b: 7, a: 128 }
  ],
  mask: [true, false]
};
const kImage: DecodedRasterImage = {
  width: 2,
  height: 1,
  pixels: kSnapshot.pixels
};

async function denied(): Promise<never> {
  throw new Error("denied");
}

function clipboardHolding(
  data: Record<string, string>,
  options: Partial<SelectionClipboardOptions> = {}
): SelectionClipboard {
  const item: ClipboardItem = {
    types: Object.keys(data),
    presentationStyle: "unspecified",
    getType: async(type) => new Blob([data[type]], { type })
  };

  return new SelectionClipboard({
    adapter: {
      read: async() => [item],
      write: denied
    },
    decodeRaster: async() => kImage,
    ...options
  });
}

describe("SelectionClipboard", () => {
  before(() => {
    Object.assign(globalThis, {
      ClipboardItem: window.ClipboardItem
    });
  });
  after(() => {
    Reflect.deleteProperty(globalThis, "ClipboardItem");
  });

  test("copies a PNG, plus its metadata when the browser supports the type", async() => {
    for (const supported of [true, false]) {
      const written: ClipboardItem[] = [];
      const clipboard = new SelectionClipboard({
        adapter: {
          read: denied,
          write: async(items) => void written.push(...items)
        },
        supportsType: (type) => supported && type === JOLLYPIXEL_CLIPBOARD_TYPE
      });

      assert.deepEqual(await clipboard.copy(kSnapshot), {
        operation: "copy",
        code: "copied",
        source: "system"
      });
      assert.deepEqual(
        written.map((item) => item.types),
        [["image/png", ...(supported ? [JOLLYPIXEL_CLIPBOARD_TYPE] : [])]]
      );
    }
  });

  test("pastes its own defensive copy when the system clipboard is unusable", async() => {
    for (const [adapter, failure] of [
      [null, "no-image"],
      [{ read: denied, write: denied }, "access-denied"]
    ] as const) {
      const clipboard = new SelectionClipboard({ adapter });
      assert.deepEqual(await clipboard.read(8), {
        result: { operation: "paste", code: failure }
      });

      const input = structuredClone(kSnapshot);
      assert.deepEqual(await clipboard.copy(input), {
        operation: "copy",
        code: "copied-internal-only",
        source: "internal"
      });
      input.pixels[0].r = 99;
      input.mask[0] = false;
      input.rect.width = 1;

      const { selection } = await clipboard.read(8);
      assert.ok(selection);
      selection.pixels[0].r = 99;
      assert.deepEqual(await clipboard.read(2), {
        result: { operation: "paste", code: "pasted", source: "internal" },
        selection: { ...kImage, mask: [true, false] }
      });
      assert.deepEqual((await clipboard.read(1)).result, {
        operation: "paste",
        code: "image-too-large",
        source: "internal",
        maxSize: 1
      });
    }
  });

  test("ignores the internal copy once the system clipboard holds something else", async() => {
    const clipboard = clipboardHolding({ "text/plain": "text" });
    await clipboard.copy(kSnapshot);

    assert.deepEqual(await clipboard.read(8), {
      result: { operation: "paste", code: "no-image", source: "system" }
    });
  });

  test("pastes every supported raster type, selecting its visible pixels", async() => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
      assert.deepEqual(
        await clipboardHolding({ [type]: type }).read(2),
        {
          result: { operation: "paste", code: "pasted", source: "system" },
          selection: { ...kImage, mask: [true, true] }
        },
        type
      );
    }
  });

  test("reports rasters that are undecodable, inconsistent, too large or empty", async() => {
    const invisible = kImage.pixels.map((pixel) => {
      return { ...pixel, a: 0 };
    });

    for (const [image, code] of [
      [null, "decode-failed"],
      [{ width: 0 }, "decode-failed"],
      [{ height: 2 }, "decode-failed"],
      [{ width: 9 }, "image-too-large"],
      [{ height: 9 }, "image-too-large"],
      [{ pixels: invisible }, "image-empty"]
    ] as const) {
      const clipboard = clipboardHolding({ "image/png": "png" }, {
        decodeRaster: image === null ?
          denied :
          async() => Object.assign({}, kImage, image)
      });
      const { result, selection } = await clipboard.read(8);

      assert.equal(result.code, code);
      assert.equal(selection, undefined);
    }
  });

  test("prefers valid selection metadata over the PNG raster", async() => {
    const pixels = [
      { r: 200, g: 100, b: 50, a: 3 },
      { r: 5, g: 6, b: 7, a: 128 }
    ];
    const metadata = JSON.stringify(
      encodeSelectionMetadata({ ...kSnapshot, pixels })
    );

    for (const [text, selection] of [
      [metadata, { width: 2, height: 1, pixels, mask: [true, false] }],
      ["not-json", { ...kImage, mask: [true, true] }]
    ] as const) {
      const pasted = await clipboardHolding({
        "image/png": "png",
        [JOLLYPIXEL_CLIPBOARD_TYPE]: text
      }).read(8);

      assert.deepEqual(pasted.selection, selection);
    }
  });
});
