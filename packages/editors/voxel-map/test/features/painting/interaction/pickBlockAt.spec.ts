// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { pickBlockAt } from "../../../../src/features/painting/interaction/pickBlockAt.ts";
import {
  BrushFootprint,
  type BrushFootprintOptions
} from "../../../../src/features/painting/model/BrushFootprint.ts";
import {
  cell,
  fillLayer,
  type BlockCells
} from "../../../helpers/voxels.ts";

function footprint(
  size: number,
  pattern: BrushFootprintOptions["pattern"] = "square"
): BrushFootprint {
  return new BrushFootprint({
    position: cell(0, 0, 0),
    size,
    pattern
  });
}

function createView(
  cells: BlockCells
): VoxelView {
  const view = new VoxelView(new VoxelDocument());
  fillLayer(view.document.world, "Ground", cells);

  return view;
}

describe("pickBlockAt", () => {
  it("reads the centre cell first, then the rest of the footprint, on its own height", () => {
    const cases: [BlockCells, BrushFootprint, number | null][] = [
      [{ "0,0,0": 7, "-1,0,-1": 9 }, footprint(3), 7],
      [{ "1,0,1": 9 }, footprint(3), 9],
      [{ "1,0,0": 9 }, footprint(1), null],
      [{ "2,0,0": 9 }, footprint(3), null],
      [{ "0,1,0": 9 }, footprint(3), null],
      [{ "-2,0,-2": 9 }, footprint(4), 9],
      [{ "-2,0,-2": 9 }, footprint(4, "circle"), null]
    ];

    for (const [cells, area, expected] of cases) {
      assert.equal(
        pickBlockAt(createView(cells), area),
        expected,
        `${JSON.stringify(cells)} ${area.pattern} ${area.size}`
      );
    }
  });

  it("reads only the layers the view draws, saved-hidden ones included", () => {
    const view = createView({ "0,0,0": 7 });
    const { world } = view.document;
    world.addLayer("Draft", { visible: false });
    fillLayer(world, "Draft", { "0,0,0": 3 });
    assert.equal(pickBlockAt(view, footprint(1)), 7);

    view.layerVisibility.override("Ground", false);
    view.layerVisibility.override("Draft", true);
    assert.equal(pickBlockAt(view, footprint(1)), 3);
  });
});
