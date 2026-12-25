// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  UVRegion,
  type SelectionRect
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { TextureSizeChoices } from "../../../src/textures/resize/TextureSizeChoices.ts";

function enabled(
  axis: "x" | "y",
  ...rects: SelectionRect[]
): number[] {
  const regions = rects.map((rect, index) => UVRegion.from({
    id: `region-${index}`,
    color: "#ff0000",
    state: "stacked",
    rect
  }));

  return new TextureSizeChoices(regions, 2048, { x: 64, y: 64 })
    .axis(axis)
    .filter((option) => option.disabled !== true)
    .map((option) => option.value);
}

describe("TextureSizeChoices", () => {
  test("disables sizes that would cut off a UV region, never the current one", () => {
    const wide = { x: 40, y: 0, width: 24, height: 8 };
    const tall = { x: 0, y: 10, width: 8, height: 20 };
    const fractional = { x: 0, y: 0, width: 8, height: 16.5 };
    const overflowing = { x: 0, y: 0, width: 80, height: 8 };

    assert.deepEqual(enabled("x", wide, tall), [64, 128, 256, 512, 1024, 2048]);
    assert.deepEqual(enabled("y", wide, tall), [32, 64, 128, 256, 512, 1024, 2048]);
    assert.deepEqual(enabled("y", fractional), [32, 64, 128, 256, 512, 1024, 2048]);
    assert.deepEqual(enabled("x", overflowing), [64, 128, 256, 512, 1024, 2048]);
  });

  test("lists an imported off-grid size and stops at the maximum size", () => {
    const choices = new TextureSizeChoices([], 256, { x: 48, y: 64 });

    assert.deepEqual(
      choices.axis("x").map((option) => option.value),
      [16, 32, 48, 64, 128, 256]
    );
  });
});
