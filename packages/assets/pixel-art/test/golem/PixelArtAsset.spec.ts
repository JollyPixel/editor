// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ColorParseError } from "@jolly-pixel/color";
import { TestStudio } from "@jolly-pixel/golem.kit/testing";

// Import Internal Dependencies
import { pixelArtAssetKind } from "#src/asset/pixelArtAssetKind.ts";
import { PIXEL_CURSOR_PRESENCE_KEY } from "#src/network/presence/PixelCursorSync.ts";
import {
  GOLEM_KINDS,
  pixelCursor,
  pixelIntents,
  type PixelArtAsset
} from "#src/golem/index.ts";

// CONSTANTS
const kIntents = pixelIntents<PixelArtAsset>();

async function openTexture(
  size = 8
) {
  const studio = new TestStudio({ kinds: GOLEM_KINDS });
  const hosted = studio.host(
    "textures/hero.pixelart",
    pixelArtAssetKind({ defaultSize: { x: size, y: size } })
  );

  return {
    hosted,
    texture: await studio.open(hosted.id, "pixelart")
  };
}

describe("PixelArtAsset", () => {
  test("paints and reads pixels the studio keeps, with the golem's cursor", async() => {
    const { texture, hosted } = await openTexture();
    assert.equal(
      await kIntents.fillRect.run(texture, { x: 0, y: 0, width: 2, height: 2, color: "#ff0000" }),
      4
    );
    assert.equal(await kIntents.paintPixels.run(texture, {
      pixels: [
        { x: 2, y: 0, color: "#0000ff" },
        { x: 3, y: 0, color: "#00ff0080" },
        { x: 2, y: 1, color: "#0000FFFF" }
      ]
    }), 3);
    await texture.settled();

    const { buffer } = hosted.state.document;
    assert.deepEqual(buffer.samplePixel(1, 1), [255, 0, 0, 255]);
    assert.deepEqual(buffer.samplePixel(3, 0), [0, 255, 0, 128]);
    assert.equal(hosted.room.sent.length, 3, "one stroke per color");
    assert.deepEqual(hosted.room.presence[PIXEL_CURSOR_PRESENCE_KEY], { x: 3, y: 0 });
    assert.equal(pixelCursor([]), null);

    const rect = { x: 1, y: 0, width: 3, height: 2 };
    assert.deepEqual(await kIntents.readPixels.run(texture, rect), {
      ...rect,
      rows: [
        ["#ff0000ff", "#0000ffff", "#00ff0080"],
        ["#ff0000ff", "#0000ffff", "#ffffffff"]
      ]
    });
  });

  test("replaces the palette, resizes, and summarizes the document", async() => {
    const { texture, hosted } = await openTexture();
    const bounds = { x: 1, y: 0, width: 2, height: 2 };
    await kIntents.replacePalette.run(texture, { colors: ["#000000", "#ffcc00"] });
    await texture.pixels.resize({ x: 4, y: 2 });
    await texture.apply([{
      action: "uv-region-created",
      metadata: { region: { id: "r1", color: "#f00", state: "stacked", rect: bounds } }
    }]);
    await texture.settled();

    assert.deepEqual(hosted.state.document.buffer.size(), { x: 4, y: 2 });
    assert.deepEqual(texture.read(), {
      size: { x: 4, y: 2 },
      palette: ["#000000ff", "#ffcc00ff"],
      regions: [{ id: "r1", name: null, bounds }]
    });
  });

  test("sends nothing for pixels outside the texture or an unknown color", async() => {
    const { texture, hosted } = await openTexture();
    const { pixels } = texture;
    const { size, maxSize } = pixels;
    const unit = { x: 0, y: 0, width: 1, height: 1 };

    assert.ok(maxSize >= size.x);
    await assert.rejects(pixels.paintPixels({ pixels: [{ x: size.x, y: 0, color: "#fff" }] }), RangeError);
    for (const rect of [{ ...unit, y: 8 }, { ...unit, x: -1 }, { ...unit, x: 0.5 }, { ...unit, width: 0 }]) {
      await assert.rejects(pixels.fillRect({ ...rect, color: "#fff" }), RangeError, JSON.stringify(rect));
    }
    await assert.rejects(pixels.fillRect({ ...unit, color: "#zz0000" }), ColorParseError);
    assert.equal(hosted.room.sent.length, 0);
  });

  test("splits a large fill into several strokes, and refuses a large read", async() => {
    const { texture, hosted } = await openTexture(130);
    const rect = { x: 0, y: 0, width: 130, height: 130 };

    assert.equal(await texture.pixels.fillRect({ ...rect, color: "#ff0000" }), 16_900);
    await texture.settled();
    assert.equal(hosted.room.sent.length, 2);
    assert.deepEqual(hosted.state.document.buffer.samplePixel(129, 129), [255, 0, 0, 255]);
    assert.throws(() => texture.pixels.readPixels(rect), RangeError);
  });
});
