// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  RectArea,
  type UVLayoutData
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockUvLayouts } from "#src/model/nodes/BlockUvLayouts.ts";

// CONSTANTS
const kNet = new BlockUvLayouts([BlockUvLayouts.net()]).extent;

describe("BlockUvLayouts.resized", () => {
  const kUnit = { x: 1, y: 1, z: 1 };
  const kWide = { x: 2, y: 1, z: 1 };
  const kTexture256 = { x: 256, y: 256 };

  function faceSizes(
    layout: UVLayoutData
  ): Record<string, [number, number]> {
    const faces = layout.faces ?? {};

    return Object.fromEntries(Object.entries(faces).map(([slot, geometry]) => {
      const { width, height } = "rect" in geometry ? geometry.rect : geometry;

      return [slot, [width, height]];
    }));
  }

  test("scales each face of an unfolded net along its own axes and packs it again where it started", () => {
    const origin = { x: 16, y: 32 };
    const resized = new BlockUvLayouts([]).resized(BlockUvLayouts.net(origin), kUnit, kWide, kTexture256);
    const bounds = BlockUvLayouts.bounds(resized);

    assert.equal(resized.state, "unfolded");
    assert.deepEqual(faceSizes(resized), {
      front: [32, 16],
      back: [32, 16],
      left: [16, 16],
      right: [16, 16],
      top: [32, 16],
      bottom: [32, 16]
    });
    assert.deepEqual([bounds.x, bounds.y], [origin.x, origin.y]);
  });

  test("keeps the texel density a block already had", () => {
    const free: UVLayoutData = {
      state: "free",
      faces: { front: { x: 0, y: 0, width: 24, height: 8 } }
    };

    assert.deepEqual(
      new BlockUvLayouts([]).resized(free, { x: 1.5, y: 0.5, z: 1 }, { x: 3, y: 1, z: 1 }, kTexture256),
      {
        state: "free",
        faces: { front: { x: 0, y: 0, width: 48, height: 16 } },
        activeFaces: ["front"]
      }
    );
  });

  test("resizes free faces in place, swapping the axes of a quarter-turned face", () => {
    const free: UVLayoutData = {
      state: "free",
      faces: {
        front: { x: 0, y: 0, width: 16, height: 16, rotation: 1 },
        top: { x: 40, y: 8, width: 16, height: 16 }
      }
    };
    const resized = new BlockUvLayouts([]).resized(free, kUnit, { x: 1, y: 2, z: 1 }, kTexture256);

    assert.deepEqual(resized.faces, {
      front: { x: 0, y: 0, width: 32, height: 16, rotation: 1 },
      top: { x: 40, y: 8, width: 16, height: 16 }
    });
  });

  test("rounds faces to whole pixels and never below one", () => {
    const free: UVLayoutData = {
      state: "free",
      faces: { front: { x: 0, y: 0, width: 3, height: 10 } }
    };
    const resized = new BlockUvLayouts([]).resized(free, kUnit, { x: 0.1, y: 1.26, z: 1 }, kTexture256);

    assert.deepEqual(faceSizes(resized), { front: [1, 13] });
  });

  test("scales the sides of a round shape by its girth and height", () => {
    const cell = { x: 0, y: 0, width: 16, height: 16 };
    const unfolded: UVLayoutData = {
      state: "free",
      faces: { "side-0": cell, top: { ...cell, x: 16 } }
    };
    const resized = new BlockUvLayouts([]).resized(unfolded, kUnit, { x: 2, y: 3, z: 1 }, kTexture256);

    assert.deepEqual(faceSizes(resized), {
      "side-0": [24, 48],
      top: [32, 16]
    });
  });

  test("returns the same layout when it is stacked or no face changes size", () => {
    const layouts = new BlockUvLayouts([]);
    const stacked = BlockUvLayouts.net(BlockUvLayouts.ORIGIN, { type: "cylinder", sides: 3 });
    const net = BlockUvLayouts.net();

    assert.equal(layouts.resized(stacked, kUnit, kWide, kTexture256), stacked);
    assert.equal(layouts.resized(net, kUnit, { x: 1.01, y: 1, z: 1 }, kTexture256), net);
  });

  test("moves a grown net to free space when it would overlap another block or leave the texture", () => {
    const other = BlockUvLayouts.net({ x: kNet.x, y: 0 });
    const texture = { x: kNet.x * 4, y: kNet.y * 4 };
    const resized = new BlockUvLayouts([other]).resized(BlockUvLayouts.net(), kUnit, kWide, texture);
    const bounds = BlockUvLayouts.bounds(resized);

    assert.equal(RectArea.from(BlockUvLayouts.bounds(other)).intersects(bounds), false);
    assert.ok(bounds.x + bounds.width <= texture.x && bounds.y + bounds.height <= texture.y);
    assert.deepEqual(faceSizes(resized).front, [32, 16]);
  });

  test("keeps a grown net where it was when no free space is left", () => {
    const net = BlockUvLayouts.net();
    const resized = new BlockUvLayouts([net]).resized(net, kUnit, kWide, kNet);
    const bounds = BlockUvLayouts.bounds(resized);

    assert.deepEqual([bounds.x, bounds.y], [0, 0]);
  });
});
