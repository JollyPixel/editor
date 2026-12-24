// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  rescaleTileRef,
  resolveTileRect,
  resolveTileRef,
  rotateTileBounds,
  rotateTileUv,
  tileFootprint,
  tileRefFromRect,
  type ResolvedTileRef,
  type TileBounds,
  type TileSpan
} from "../../../src/document/blocksets/index.ts";

// CONSTANTS
const kSlope = { u: 1, v: Math.SQRT2 };
const kTopHalf = { u0: 0, v0: 0.5, u1: 1, v1: 1 };

describe("tile rects", () => {
  it("place a tile reference in the atlas and read it back", () => {
    const cases: [
      name: string,
      ref: ResolvedTileRef,
      rect: number[],
      bounds?: TileBounds,
      span?: TileSpan
    ][] = [
      ["one tile", { col: 2, row: 1 }, [32, 16, 16, 16]],
      ["spanned", { col: 2, row: 1 }, [32, 16, 16, 23], undefined, kSlope],
      [
        "sized and bounded",
        { col: 1, row: 1, size: 32 },
        [32, 32, 16, 16],
        { u0: 0.5, v0: 0, u1: 1, v1: 0.5 }
      ],
      [
        "off-center bounds",
        { blocksetId: "a", col: 3, row: 2, size: 32 },
        [56, 40, 24, 24],
        { u0: 0.25, v0: 0, u1: 1, v1: 0.75 }
      ],
      [
        "spanned and bounded",
        { col: 3, row: 2 },
        [48, 43.5, 16, 11.5],
        { u0: 0, v0: 0, u1: 1, v1: 0.5 },
        kSlope
      ],
      ["upper half", { col: 1, row: 2 }, [16, 32, 16, 8], kTopHalf],
      ["rotated and bounded", { col: 1, row: 1, rotation: 1 }, [24, 16, 8, 16], kTopHalf],
      ["rotated and spanned", { col: 2, row: 1, rotation: 3 }, [32, 16, 23, 16], undefined, kSlope]
    ];
    for (const [name, ref, [x, y, width, height], bounds, span] of cases) {
      const rect = resolveTileRect(ref, 16, bounds, span);
      assert.deepEqual(rect, { x, y, width, height }, name);
      assert.deepEqual(tileRefFromRect(rect, { ...ref, col: 0, row: 0 }, 16, bounds, span), ref, name);
    }
  });

  it("round a footprint to whole texels, at least one, swapped by an odd rotation", () => {
    assert.deepEqual(tileFootprint(16), { width: 16, height: 16 });
    assert.deepEqual(tileFootprint(0.2), { width: 1, height: 1 });
    assert.deepEqual(
      [8, 16, 32, 64].map((size) => tileFootprint(size, kSlope).height),
      [11, 23, 45, 91]
    );
    assert.deepEqual(tileFootprint(16, kSlope, 1), { width: 23, height: 16 });
    assert.deepEqual(tileFootprint(16, kSlope, 2), { width: 16, height: 23 });
  });
});

describe("tile rotation", () => {
  it("turns tile-local uvs clockwise in image space", () => {
    assert.deepEqual(rotateTileUv(0.25, 0.75), [0.25, 0.75]);
    assert.deepEqual(rotateTileUv(0, 1, 1), [1, 1]);
    assert.deepEqual(rotateTileUv(1, 1, 1), [1, 0]);
    assert.deepEqual(rotateTileUv(0.25, 0.75, 2), [0.75, 0.25]);
    assert.deepEqual(rotateTileUv(0.25, 0.75, 3), [0.25, 0.25]);
  });

  it("turns bounds inside the footprint and back after four turns", () => {
    const turned = rotateTileBounds(kTopHalf, 1);
    assert.deepEqual(turned, { u0: 0.5, v0: 0, u1: 1, v1: 1 });
    assert.deepEqual(rotateTileBounds(turned, 3), kTopHalf);
  });
});

describe("resolveTileRef", () => {
  it("copies a reference, filling a blockset it does not name", () => {
    const ref = Object.freeze({ col: 1, row: 1 });
    const decor = { ...ref, blocksetId: "decor" };
    assert.deepEqual(resolveTileRef([2, 3], "atlas"), { col: 2, row: 3, blocksetId: "atlas" });
    assert.deepEqual(resolveTileRef(ref, "atlas"), { ...ref, blocksetId: "atlas" });
    assert.deepEqual(resolveTileRef(decor, "atlas"), decor);
    assert.deepEqual(resolveTileRef(ref), ref);
    assert.notEqual(resolveTileRef(ref), ref);
  });
});

describe("rescaleTileRef", () => {
  it("keeps the same texels on the new grid, for its own blockset alone", () => {
    const rescale = { blocksetId: "a", from: 16, to: 32 };
    const ref = { blocksetId: "a", col: 2, row: 3 };
    const other = { blocksetId: "b", col: 1, row: 1 };
    assert.deepEqual(rescaleTileRef(ref, rescale), { ...ref, col: 1, row: 1.5, size: 16 });
    assert.equal(rescaleTileRef({ ...ref, size: 8 }, rescale).size, 8);
    assert.equal(rescaleTileRef(other, rescale), other);
  });
});
