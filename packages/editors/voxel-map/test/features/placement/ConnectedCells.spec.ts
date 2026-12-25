// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { packVoxel } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { ConnectedCells } from "../../../src/features/placement/ConnectedCells.ts";
import {
  cell,
  createWorld,
  packedCells,
  type BlockCells
} from "../../helpers/voxels.ts";

function createLayer(
  cells: BlockCells
) {
  const layer = createWorld({ Draft: cells }).findLayer("Draft");
  assert.ok(layer);

  return layer;
}

describe("ConnectedCells", () => {
  test("collects face neighbours and skips edge and corner neighbours", () => {
    const layer = createLayer({
      "0,0,0": 1,
      "1,0,0": 1,
      "2,0,0": 1,
      "2,0,1": 1,
      "2,0,2": 1,
      "0,0,2": 1,
      "0,1,1": 1,
      "3,1,3": 1
    });

    const cells = ConnectedCells.flood(layer, cell(2, 0, 1));
    assert.ok(cells);

    assert.equal(cells.size, 5);
    assert.deepEqual(
      [...cells].map(({ x, y, z }) => `${x},${y},${z}`).sort(),
      ["0,0,0", "1,0,0", "2,0,0", "2,0,1", "2,0,2"]
    );
    assert.deepEqual(cells.bounds.toJSON(), {
      min: cell(0, 0, 0),
      max: cell(3, 1, 3)
    });
  });

  test("finds nothing from an empty cell, and refuses incomplete voxels", () => {
    assert.equal(ConnectedCells.flood(createLayer({ "0,0,0": 1 }), cell(1, 0, 0)), null);
    assert.throws(() => new ConnectedCells([], [], []), RangeError);
    assert.throws(() => new ConnectedCells([0, 0], [1], [-1]), RangeError);
    assert.throws(() => new ConnectedCells([0, 0, 0], [1], []), RangeError);
  });

  test("keeps the second shape of a merged cell in its template", () => {
    const layer = createLayer({ "0,0,0": 1 });
    const merged = [packVoxel(2, 0), packVoxel(3, 1)] as const;
    layer.writePackedAt(cell(1, 0, 0), ...merged);

    const template = ConnectedCells.flood(layer, cell(0, 0, 0))?.toTemplate({
      id: "group",
      name: "Group"
    });
    assert.ok(template);

    assert.deepEqual(packedCells(template.placedVoxels(template.pivot))["1,0,0"], merged);
  });
});
