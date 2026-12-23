// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createPixelArtFile,
  decodePixelArtFile,
  deserializePixelDocument,
  encodePixelArtFile,
  InvalidPixelArtFileError,
  serializePixelDocument
} from "#src/serialization/index.ts";
import { PixelDocumentState } from "#src/sync/PixelDocumentState.ts";
import { PixelBuffer } from "#src/buffer/PixelBuffer.ts";
import { NormalMapConfig } from "#src/normal/NormalMapConfig.ts";
import { ColorPalette } from "#src/palette/ColorPalette.ts";
import type { Vec2 } from "#src/types.ts";
import { RED, rgba } from "../helpers/colors.ts";

// CONSTANTS
const kNet = {
  id: "caps",
  name: "Caps",
  rows: [[["top", "bottom"], null, ["front"]]]
};

function createState(
  size: Vec2 = { x: 2, y: 2 },
  maxSize?: number
): PixelDocumentState {
  return new PixelDocumentState({
    buffer: new PixelBuffer({ size, maxSize })
  });
}

function createFullState(): PixelDocumentState {
  const state = createState({ x: 3, y: 2 });
  state.buffer.drawPixels([{ x: 1, y: 1 }], RED);
  state.uv.restore({
    state: "stacked",
    id: "region-1",
    color: "#ff0000",
    rect: { x: 0, y: 0, width: 2, height: 2 }
  });
  state.apply({
    action: "palette-color-changed",
    metadata: { index: 9, color: { r: 12, g: 34, b: 56, a: 128 } }
  });
  state.apply({
    action: "uv-net-saved",
    metadata: { net: kNet }
  });
  state.apply({
    action: "uv-net-default-changed",
    metadata: { id: kNet.id }
  });
  state.apply({
    action: "normal-map-toggled",
    metadata: {
      config: NormalMapConfig.create({ strength: 4 })
        .withZone({ regionId: "glass", settings: "off" })
        .toJSON()
    }
  });

  return state;
}

function throwsInvalidFile(
  run: () => unknown,
  message: RegExp
): void {
  assert.throws(run, { name: "InvalidPixelArtFileError", message });
}

describe("PixelArtFile", () => {
  test("round-trips the complete document state", () => {
    const source = createFullState();
    const file = decodePixelArtFile(
      encodePixelArtFile(serializePixelDocument(source))
    );
    const target = createState();

    deserializePixelDocument(file, target);

    assert.deepEqual(target.buffer.size(), { x: 3, y: 2 });
    assert.deepEqual(target.buffer.samplePixel(1, 1), rgba(RED));
    assert.deepEqual(target.palette.colorAt(9), { r: 12, g: 34, b: 56, a: 128 });
    assert.deepEqual(target.uvNets.toJSON(), { defaultId: "caps", nets: [kNet] });
    assert.deepEqual(target.normalMap?.toJSON(), source.normalMap?.toJSON());
    assert.deepEqual([...target.uv].map((region) => region.id), ["region-1"]);
    assert.deepEqual(serializePixelDocument(target), file);
  });

  test("replaces the target state, so absent fields reset to their defaults", () => {
    const target = createFullState();
    const file = serializePixelDocument(createState());
    assert.deepEqual(
      Object.keys(file).sort(),
      ["palette", "pixels", "size", "uvRegions", "version"]
    );
    delete file.palette;

    deserializePixelDocument(
      decodePixelArtFile(encodePixelArtFile(file)),
      target
    );

    assert.deepEqual(
      serializePixelDocument(target),
      serializePixelDocument(createState())
    );
  });

  test("rejects malformed fields", () => {
    const region = {
      id: "broken",
      color: "#fff",
      state: "stacked",
      rect: { x: 0, y: 0, width: 1, height: 1 }
    };
    const palette = ColorPalette.create().toJSON();

    for (const [field, values] of Object.entries({
      version: [undefined, 2],
      size: [{ x: 1.5, y: 1 }, { x: 0, y: 1 }, { x: 1 }],
      pixels: [undefined, 12],
      uvRegions: [
        undefined,
        [{ ...region, state: "free", faces: {} }],
        [{ ...region, stackedFace: "missing" }]
      ],
      normalMap: [{ defaults: { strength: 2 }, zones: [] }],
      palette: [
        null,
        [],
        Array.from({ length: 257 }, () => RED),
        [...palette, { ...RED, a: 256 }],
        [...palette, { ...RED, r: 0.5 }]
      ],
      uvNets: [
        null,
        { nets: null },
        { defaultId: 1, nets: [] },
        { defaultId: "", nets: [] },
        { nets: [{ ...kNet, id: "" }] },
        { nets: [{ ...kNet, rows: [] }] },
        { nets: [{ ...kNet, rows: [[["top"], ["top"]]] }] },
        { nets: [{ ...kNet, rows: [["top"]] }] },
        { nets: [kNet, kNet] }
      ]
    })) {
      for (const value of values) {
        const file = JSON.stringify({
          ...createPixelArtFile({ x: 1, y: 1 }),
          [field]: value
        });
        throwsInvalidFile(
          () => decodePixelArtFile(new TextEncoder().encode(file)),
          new RegExp(`: (unsupported )?${field} `)
        );
      }
    }
  });

  test("rejects a payload that is not a JSON object", () => {
    for (const [payload, message] of [
      ["{oops", /payload is not JSON/],
      ["12", /payload is not an object/]
    ] as const) {
      throwsInvalidFile(
        () => decodePixelArtFile(new TextEncoder().encode(payload)),
        message
      );
    }
  });

  test("refuses to load a size the buffer rejects or too few pixels", () => {
    const state = createState({ x: 2, y: 2 }, 4);

    throwsInvalidFile(
      () => deserializePixelDocument(createPixelArtFile({ x: 5, y: 2 }), state),
      /exceeds the buffer bounds/
    );
    throwsInvalidFile(
      () => deserializePixelDocument({
        ...createPixelArtFile({ x: 2, y: 2 }),
        pixels: "AAAA"
      }, state),
      /pixels hold 3 bytes, expected 16/
    );
  });
});

describe("createPixelArtFile", () => {
  test("creates a transparent file with the default palette, or the given pixels", () => {
    assert.deepEqual(createPixelArtFile({ x: 1, y: 2 }), {
      version: 1,
      size: { x: 1, y: 2 },
      pixels: "AAAAAAAAAAA=",
      uvRegions: [],
      palette: ColorPalette.create().toJSON()
    });
    assert.equal(
      createPixelArtFile({ x: 1, y: 1 }, Uint8Array.of(1, 2, 3, 4)).pixels,
      "AQIDBA=="
    );
  });

  test("rejects an empty size or a pixel length mismatch", () => {
    assert.throws(
      () => createPixelArtFile({ x: 0, y: 1 }),
      InvalidPixelArtFileError
    );
    assert.throws(
      () => createPixelArtFile({ x: 1, y: 1 }, new Uint8Array(3)),
      InvalidPixelArtFileError
    );
  });
});
