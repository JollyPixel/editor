// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlocksetList,
  BlocksetAtlases,
  type AtlasImage
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  AtlasPixels,
  readImagePixels,
  type PixelBuffer
} from "../../../../src/features/blocks/rendering/AtlasPixels.ts";

// CONSTANTS
const kPixels: PixelBuffer = {
  width: 1,
  height: 1,
  data: new Uint8ClampedArray([255, 255, 255, 255])
};

function createCanvas(
  width: number,
  height: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  return canvas;
}

function setup(
  pixels: PixelBuffer | null
) {
  const atlases = new BlocksetAtlases({
    blocksets: new BlocksetList([
      {
        id: "atlas",
        src: "atlas.png",
        tileSize: 1
      }
    ])
  });
  const texture = new THREE.Texture<AtlasImage>(createCanvas(1, 1));
  atlases.registerTexture("atlas", texture);
  let reads = 0;

  return {
    texture,
    atlasPixels: new AtlasPixels(atlases, () => {
      reads++;

      return pixels;
    }),
    reads: () => reads
  };
}

describe("readImagePixels", () => {
  it("returns null for an empty image", () => {
    assert.equal(readImagePixels(createCanvas(0, 0)), null);
  });

  it("returns null for an image without a decoded size", () => {
    assert.equal(readImagePixels(document.createElement("img")), null);
  });
});

describe("AtlasPixels", () => {
  it("reads a texture once and gives the same snapshot until it changes", () => {
    const { atlasPixels, texture, reads } = setup(kPixels);

    const first = atlasPixels.read("atlas");
    assert.equal(first?.pixels, kPixels);
    assert.equal(atlasPixels.read("atlas"), first);
    assert.equal(atlasPixels.read(undefined), first);
    assert.equal(reads(), 1);

    texture.needsUpdate = true;
    const second = atlasPixels.read("atlas");

    assert.notEqual(second, first);
    assert.equal(reads(), 2);
  });

  it("has no snapshot for an unknown blockset or an unreadable image", () => {
    assert.equal(setup(kPixels).atlasPixels.read("gone"), null);

    const unreadable = setup(null);
    assert.equal(unreadable.atlasPixels.read("atlas"), null);
    assert.equal(unreadable.atlasPixels.read("atlas"), null);
    assert.equal(unreadable.reads(), 1);
  });
});
