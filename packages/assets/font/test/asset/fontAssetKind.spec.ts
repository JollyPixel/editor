// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  InvalidAssetFileError,
  JSON_CONTENT_TYPE
} from "@jolly-pixel/asset-server";
import {
  LiveAssetRoom,
  mockAssetRoom
} from "@jolly-pixel/asset-server/testing";
import opentype from "opentype.js";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  encodeTypeface,
  FONT_ASSET,
  fontAssetKind,
  InvalidTypefaceError,
  type Typeface
} from "#src/index.ts";
import { fontDocumentKind } from "#src/network/client.ts";

// CONSTANTS
const kHandler = fontAssetKind();
const kConversions = Object.entries(kHandler.conversions ?? {});
const kLetter = {
  ha: 903,
  x_min: 0,
  x_max: 0,
  o: "m 139 0 l 139 972 b 694 972 324 1065 510 1065 z"
};
const kTypeface: Typeface = {
  glyphs: {
    " ": { ha: 417, x_min: 0, x_max: 0, o: "" },
    A: kLetter,
    "😀": kLetter
  },
  familyName: "Fixture Regular",
  ascender: 1111,
  descender: -278,
  underlinePosition: -100,
  underlineThickness: 50,
  boundingBox: { xMin: 0, xMax: 500, yMin: 0, yMax: 800 },
  resolution: 1000
};

function fontFile(): Uint8Array {
  const path = new opentype.Path();
  path.moveTo(100, 0);
  path.lineTo(100, 700);
  path.quadraticCurveTo(300, 800, 500, 700);
  path.close();
  const letter = new opentype.Glyph({
    name: "A",
    unicode: 0x1F600,
    advanceWidth: 650,
    path
  });
  letter.unicodes.push(65);

  const empty = new opentype.Path();
  const font = new opentype.Font({
    familyName: "Fixture",
    styleName: "Regular",
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs: [
      new opentype.Glyph({
        name: ".notdef",
        advanceWidth: 650,
        path: empty
      }),
      new opentype.Glyph({
        name: "space",
        unicode: 32,
        advanceWidth: 300,
        path: empty
      }),
      letter
    ]
  });
  Object.assign(font.tables, {
    post: { underlinePosition: -100, underlineThickness: 50 }
  });

  return new Uint8Array(font.toArrayBuffer());
}

describe("fontAssetKind", () => {
  test("stores .typeface.json files, converted from fonts and never created empty", () => {
    assert.deepEqual(ASSET_KINDS.handlers().map(({ kind }) => kind), ["font"]);
    assert.deepEqual(ASSET_KINDS.descriptors, [FONT_ASSET]);
    assert.equal(FONT_ASSET.creatable, false);
    assert.deepEqual(kHandler.extensions, { ".typeface.json": JSON_CONTENT_TYPE });
    assert.deepEqual(kConversions.map(([extension]) => extension), [".ttf", ".otf", ".woff"]);
  });

  test("converts a font file into typeface glyphs scaled to its em square", async() => {
    for (const [extension, convert] of kConversions) {
      const { content } = await convert(fontFile());
      assert.deepEqual(JSON.parse(new TextDecoder().decode(content)), kTypeface, extension);
      await assert.rejects(convert(new TextEncoder().encode("not a font")), InvalidAssetFileError, extension);
    }
  });

  test("serializes a loaded typeface back with its unknown fields, and nothing once cleared", async() => {
    const typeface = {
      ...kTypeface,
      glyphs: { A: { ha: 1, x_min: 0, x_max: 0, custom: true } },
      cssFontWeight: "normal"
    };
    const state = kHandler.create("font-1");
    for (const reset of [() => kHandler.clear(state), () => kHandler.load(state, new Uint8Array())]) {
      kHandler.load(state, encodeTypeface(typeface));
      assert.deepEqual(JSON.parse(new TextDecoder().decode(await kHandler.serialize(state))), typeface);
      reset();
      assert.deepEqual(await kHandler.serialize(state), new Uint8Array());
    }
  });

  test("refuses a file that is not JSON, or a typeface missing any of its fields", () => {
    const files = Object.keys(kTypeface).map((field) => JSON.stringify({ ...kTypeface, [field]: undefined }));
    for (const file of ["not json", JSON.stringify({ ...kTypeface, glyphs: { A: {} } }), ...files]) {
      assert.throws(
        () => kHandler.load(kHandler.create("font-1"), new TextEncoder().encode(file)),
        (error) => error instanceof InvalidAssetFileError && error.cause instanceof InvalidTypefaceError,
        file
      );
    }
  });

  test("hands the stored typeface to a joining client, or null when it is empty", async() => {
    assert.equal(fontDocumentKind().kind, kHandler.kind);
    for (const [content, expected] of [
      [encodeTypeface(kTypeface), kTypeface],
      [new Uint8Array(), null]
    ] as const) {
      const server = new LiveAssetRoom(kHandler);
      kHandler.load(server.state, content);
      const room = mockAssetRoom<never, Typeface | null>("A");
      const { document } = fontDocumentKind().syncDocument(room);
      assert.equal(document.typeface, null);

      await server.connect("A");
      const messages = server.take<Typeface | null>("A");
      assert.ok(messages.length > 0);
      messages.forEach((message) => room.receive(message));
      assert.deepEqual(document.typeface, expected);
    }
  });
});
