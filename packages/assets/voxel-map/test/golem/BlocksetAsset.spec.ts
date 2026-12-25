// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TestStudio } from "@jolly-pixel/golem.kit/testing";

// Import Internal Dependencies
import { GOLEM_KINDS } from "#src/golem/index.ts";
import { defineBlock } from "../helpers/golem.ts";

test("BlocksetAsset lists its blocks with their tiles, and paints them", async() => {
  const blockset = await defineBlock(
    new TestStudio({ kinds: GOLEM_KINDS }),
    "blocksets/rocks.blockset.json",
    "stone",
    { top: { col: 1, row: 0 } }
  );
  const { tileSize } = blockset.read();
  const tile = { x: 0, y: 0, width: tileSize, height: tileSize };

  await blockset.apply([
    {
      action: "stroke",
      metadata: {
        color: { r: 255, g: 0, b: 0, a: 255 },
        positions: [{ x: tileSize, y: 0 }]
      }
    }
  ]);
  await blockset.pixels.fillRect({ ...tile, color: "#808080" });
  await blockset.settled();

  assert.deepEqual(
    blockset.pixels.readPixels({ x: tileSize - 1, y: 0, width: 2, height: 1 }).rows,
    [["#808080ff", "#ff0000ff"]]
  );
  assert.deepEqual(blockset.blocks(), [
    {
      id: 1,
      name: "stone",
      shapeId: "cube",
      tiles: {
        default: tile,
        top: { ...tile, x: tileSize }
      }
    }
  ]);
});
