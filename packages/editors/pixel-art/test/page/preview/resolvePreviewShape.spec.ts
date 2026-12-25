// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  UVRegion,
  type UVGeometry
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { resolvePreviewShapeKind } from "../../../page/src/preview/resolvePreviewShape.ts";

// CONSTANTS
const kRect = {
  x: 0,
  y: 0,
  width: 16,
  height: 16
};
const kRegion = {
  state: "stacked",
  id: "preview-shape",
  color: "#ffffff",
  rect: kRect
} as const;

function fiveFaces(
  left: UVGeometry,
  right = left,
  first = "back"
): UVRegion {
  return new UVRegion({
    ...kRegion,
    activeFaces: [first, "left", "right", "top", "bottom"],
    faces: {
      front: kRect,
      back: kRect,
      left,
      right,
      top: kRect,
      bottom: kRect
    }
  });
}

describe("resolvePreviewShapeKind", () => {
  test("recognizes a ramp by its triangular sides, not by its active faces alone", () => {
    const side = {
      shape: "triangle",
      corner: "bottom-right",
      rect: kRect
    } as const;

    assert.equal(resolvePreviewShapeKind(fiveFaces(side)), "ramp");
    assert.equal(resolvePreviewShapeKind(fiveFaces(kRect)), "cube");
    assert.equal(resolvePreviewShapeKind(fiveFaces(side, kRect)), "cube");
    assert.equal(resolvePreviewShapeKind(fiveFaces(side, side, "front")), "cube");
    assert.equal(resolvePreviewShapeKind(new UVRegion(kRegion)), "cube");
  });
});
