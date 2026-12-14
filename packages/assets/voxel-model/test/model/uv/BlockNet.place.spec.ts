// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockShape } from "#src/model/shape/BlockShape.ts";
import {
  BlockNet,
  type NetPlacement
} from "#src/model/uv/BlockNet.ts";
import {
  netSize,
  spaceWith
} from "../../helpers/blockNets.ts";

// CONSTANTS
const kNet = netSize(BlockNet.create());
const kTexture = {
  x: kNet.x * 2,
  y: kNet.y * 2
};
const kPlaced = BlockNet.create();
const kBoxes = [BlockShape.box, BlockShape.box];

function origins(
  placement: NetPlacement
): [number, number, boolean][] {
  return placement.nets.map(({ bounds, shared }) => [bounds.x, bounds.y, shared]);
}

describe("BlockNet.place", () => {
  test("places each net in free space of a texture that fits them", () => {
    const placement = BlockNet.place(kBoxes, spaceWith(kTexture, kPlaced), kTexture.x);

    assert.deepEqual(placement.textureSize, kTexture);
    assert.deepEqual(origins(placement), [
      [kNet.x, 0, false],
      [0, kNet.y, false]
    ]);
  });

  test("doubles the shorter texture side until every net fits", () => {
    const placement = BlockNet.place(kBoxes, spaceWith(kNet, kPlaced), kTexture.y);

    assert.deepEqual(placement.textureSize, {
      x: kNet.x * 2,
      y: kNet.y * 2
    });
    assert.deepEqual(origins(placement), [
      [kNet.x, 0, false],
      [0, kNet.y, false]
    ]);
  });

  test("shares the texture origin once the texture cannot grow", () => {
    const placement = BlockNet.place(kBoxes, spaceWith(kNet, kPlaced), kNet.y);

    assert.deepEqual(placement.textureSize, kNet);
    assert.deepEqual(origins(placement), [
      [0, 0, true],
      [0, 0, true]
    ]);
  });
});
