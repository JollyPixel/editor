// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView,
  type VoxelCoord
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { applyBrushStroke } from "../../../../src/features/painting/interaction/applyBrushStroke.ts";
import {
  BrushStroke,
  type BrushStrokeOptions
} from "../../../../src/features/painting/model/BrushStroke.ts";
import { createBlock } from "../../../helpers/blockSources.ts";
import {
  cell,
  fillLayer
} from "../../../helpers/voxels.ts";

// CONSTANTS
const kOrigin = cell(0, 0, 0);
const kNext = cell(1, 0, 0);
const kLower = {
  blockId: 1,
  transform: 0
};
const kUpper = {
  blockId: 2,
  transform: 0
};

class SlabStroke {
  readonly view = new VoxelView(new VoxelDocument({
    chunkSize: 4,
    blocks: ["slabBottom", "slabTop", "ramp", "slabTop", "cube"].map(
      (shapeId, index) => createBlock({ id: index + 1, shapeId })
    )
  }));

  constructor() {
    fillLayer(this.view.document.world, "Ground", { "0,0,0": 1, "1,0,0": 1 });
  }

  static merged(): SlabStroke {
    const slabs = new SlabStroke();
    slabs.apply({ mode: "place" }, 2, [kOrigin, kNext]);

    return slabs;
  }

  apply(
    options: Pick<BrushStrokeOptions, "mode" | "aimedPart">,
    blockId: number,
    cells: VoxelCoord[] = [kOrigin],
    flipY = false
  ): boolean {
    const stroke = new BrushStroke({
      ...options,
      layerName: "Ground",
      origin: kOrigin,
      paint: options.mode === "remove" ? undefined : {
        blockId,
        rotation: 0,
        flipY
      }
    });

    return applyBrushStroke(this.view, stroke, cells, 1);
  }

  at(
    position = kOrigin
  ) {
    return this.view.document.world.voxelAt(position);
  }
}

describe("applyBrushStroke", () => {
  test("merges the brush shape into a cell holding its complement only", () => {
    const slabs = new SlabStroke();

    assert.equal(slabs.apply({ mode: "place" }, 3), false);
    assert.deepEqual(slabs.at(), kLower);

    assert.equal(slabs.apply({ mode: "place" }, 2), true);
    assert.deepEqual(slabs.at(), { ...kLower, partner: kUpper });
  });

  for (const [aimedPart, kept] of [[kUpper, kLower], [kLower, kUpper]]) {
    test(`removes the aimed half ${aimedPart.blockId} at the origin, and whole cells after it`, () => {
      const slabs = SlabStroke.merged();

      assert.equal(slabs.apply({ mode: "remove", aimedPart }, 1, [kOrigin, kNext]), true);

      assert.deepEqual(slabs.at(), kept);
      assert.equal(slabs.at(kNext), undefined);
    });
  }

  test("replaces the aimed half in one patch, turned like it when its own turn does not fit", () => {
    for (const flipY of [false, true]) {
      const slabs = SlabStroke.merged();
      const actions: string[] = [];
      slabs.view.document.on("command", (command) => actions.push(command.action));

      assert.equal(slabs.apply({ mode: "replace", aimedPart: kUpper }, 4, [kOrigin], flipY), true);
      assert.deepEqual(slabs.at(), { ...kLower, partner: { ...kUpper, blockId: 4 } }, `${flipY}`);
      assert.deepEqual(actions, ["voxels-patched"]);
    }
  });

  test("replaces the whole cell when the brush shape cannot fill the other half", () => {
    const slabs = SlabStroke.merged();

    assert.equal(slabs.apply({ mode: "replace", aimedPart: kUpper }, 5), true);
    assert.deepEqual(slabs.at(), { blockId: 5, transform: 0 });
  });

  test("writes nothing when the cells already are what the stroke makes them", () => {
    const slabs = SlabStroke.merged();

    assert.equal(slabs.apply({ mode: "replace", aimedPart: kUpper }, 2), false);
    assert.equal(slabs.apply({ mode: "remove" }, 1, [cell(0, 5, 0)]), false);
    assert.equal(slabs.apply({ mode: "replace" }, 1, []), false);
    assert.equal(new SlabStroke().apply({ mode: "replace" }, 1), false);
  });
});
