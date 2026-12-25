// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import type { ResolvedTileRef } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  AtlasPixels,
  readImagePixels
} from "../../../../src/features/blocks/rendering/AtlasPixels.ts";
import { TileOpacityProbe } from "../../../../src/features/blocks/rendering/tileOpacity.ts";
import {
  AtlasFixture,
  atlasTile
} from "../../../helpers/blockSources.ts";

function setup() {
  const atlas = new AtlasFixture();
  let reads = 0;
  const pixels = new AtlasPixels(atlas.atlases, () => {
    reads++;

    return atlas.readPixels();
  });

  return {
    atlas,
    pixels,
    probe: new TileOpacityProbe(atlas.atlases, pixels),
    reads: () => reads
  };
}

describe("AtlasPixels", () => {
  it("reads a texture once and gives the same snapshot until it changes", () => {
    const { atlas, pixels, reads } = setup();

    const first = pixels.read("atlas");
    assert.equal(first?.pixels, atlas.readPixels());
    assert.equal(pixels.read("atlas"), first);
    assert.equal(pixels.read(undefined), first);
    assert.equal(reads(), 1);

    atlas.repaint(null);
    assert.equal(pixels.read("atlas"), null);
    assert.equal(pixels.read("atlas"), null);
    assert.equal(reads(), 2);
    assert.equal(pixels.read("gone"), null);
  });

  it("reads nothing from an image without a size", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 0;
    canvas.height = 0;

    assert.equal(readImagePixels(canvas), null);
    assert.equal(readImagePixels(document.createElement("img")), null);
  });
});

describe("TileOpacityProbe", () => {
  it("finds a tile empty when no pixel inside the image reaches the cutoff", () => {
    const { atlas, probe } = setup();
    const cases: [string, ((x: number) => number) | null, ResolvedTileRef | undefined, number, boolean][] = [
      ["no tile", () => 255, undefined, 0, true],
      ["unknown blockset", () => 255, { ...atlasTile(0), blocksetId: "gone" }, 0, true],
      ["painted", (x) => (x < 2 ? 255 : 0), atlasTile(0), 0, false],
      ["transparent", (x) => (x < 2 ? 255 : 0), atlasTile(1), 0, true],
      ["default blockset", (x) => (x < 2 ? 255 : 0), { col: 1, row: 0 }, 0, true],
      ["above the cutoff", (x) => (x === 3 ? 128 : 0), atlasTile(1), 0.5, false],
      ["below the cutoff", (x) => (x === 3 ? 128 : 0), atlasTile(1), 0.6, true],
      ["past the edge", (x) => (x % 3 === 0 ? 255 : 0), atlasTile(2), 0, true],
      ["over the edge", (x) => (x % 3 === 0 ? 255 : 0), { ...atlasTile(1), size: 4 }, 0, false],
      ["unreadable image", null, atlasTile(1), 0, false]
    ];

    for (const [title, alphaAt, tile, cutoff, empty] of cases) {
      atlas.repaint(alphaAt);
      assert.equal(probe.isEmpty(tile, cutoff), empty, title);
    }
  });
});
