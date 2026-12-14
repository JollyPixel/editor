// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { boundingRect } from "#src/uv/geometry/geometry.ts";
import { UVRegion } from "#src/uv/region/UVRegion.ts";
import {
  REGION_RECT,
  makeStacked
} from "../../helpers/uv/region.ts";

// CONSTANTS
const kCell = { width: 8, height: 8 };

function makeSpread(
  state: "free" | "unfolded"
): UVRegion {
  return new UVRegion({
    id: "r1",
    color: "#f00",
    state,
    faces: {
      front: { x: 0, y: 0, ...kCell },
      back: { x: 8, y: 0, ...kCell },
      top: { x: 16, y: 0, ...kCell }
    },
    activeFaces: ["front", "top"]
  });
}

describe("UVRegion.reslotted", () => {
  test("keeps the geometry of kept slots and places added ones", () => {
    const region = makeSpread("free").reslotted(
      ["top", "side-0", "front"],
      (slot) => {
        return { x: 32, y: 0, ...kCell, ...(slot === "side-0" ? {} : { width: 1 }) };
      }
    );

    assert.deepStrictEqual(region.slots, ["top", "side-0", "front"]);
    assert.deepStrictEqual(region.slotRect("top"), { x: 16, y: 0, ...kCell });
    assert.deepStrictEqual(region.slotRect("side-0"), { x: 32, y: 0, ...kCell });
  });

  test("keeps inactive slots inactive and activates added ones, in the given order", () => {
    const region = makeSpread("free").reslotted(
      ["side-0", "back", "front"],
      () => {
        return { x: 32, y: 0, ...kCell };
      }
    );

    assert.deepStrictEqual(region.activeSlots, ["side-0", "front"]);
  });

  test("stays unfolded without repacking", () => {
    const region = makeSpread("unfolded").reslotted(["front", "top"], () => {
      throw new Error("no slot is added");
    });

    assert.strictEqual(region.state, "unfolded");
    assert.deepStrictEqual(region.slotGeometry("front"), { x: 0, y: 0, ...kCell });
  });

  test("drops the stacked face when its slot goes away", () => {
    const stacked = makeStacked().stack("left");

    const region = stacked.reslotted(["top", "bottom"], () => REGION_RECT);

    assert.strictEqual(region.state, "stacked");
    assert.strictEqual(region.stackedFace, null);
    assert.deepStrictEqual(region.slots, ["top", "bottom"]);
    assert.deepStrictEqual(region.bounds, REGION_RECT);
  });
});

describe("UVRegion.scaledFaces", () => {
  test("scales each face in its own frame, at least 1px", () => {
    const region = makeSpread("free")
      .rotated("cw", "top")
      .scaledFaces((slot) => (slot === "top" ? { x: 2, y: 0.01 } : { x: 1, y: 1 }));

    assert.deepStrictEqual(region.slotRect("front"), { x: 0, y: 0, ...kCell });
    assert.deepStrictEqual(region.slotRect("top"), { x: 16, y: 0, width: 1, height: 16 });
  });

  test("returns the same region when no face changes size", () => {
    const region = makeSpread("unfolded");

    assert.strictEqual(region.scaledFaces(() => {
      return { x: 1.01, y: 1 };
    }), region);
  });

  test("repacks an unfolded region from its top-left corner", () => {
    const region = makeSpread("unfolded").scaledFaces(() => {
      return { x: 2, y: 1 };
    });

    assert.strictEqual(region.state, "unfolded");
    assert.strictEqual(region.bounds.x, 0);
    assert.strictEqual(region.bounds.y, 0);
    assert.strictEqual(boundingRect(region.slotGeometry("front")).width, 16);
  });

  test("leaves a stacked region alone", () => {
    const region = makeStacked();

    assert.strictEqual(region.scaledFaces(() => {
      return { x: 2, y: 2 };
    }), region);
  });
});
