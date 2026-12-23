// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelView } from "../../src/view/VoxelView.ts";
import {
  VoxelTransform,
  type VoxelTransformOptions
} from "../../src/document/geometry/index.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeView } from "../helpers/view.ts";

// CONSTANTS
const kLayer = "Ground";
const kStair = 1;
const kSlabBeam = 2;
const kSlabBottom = 3;
const kSlabTop = 4;
const kRamp = 5;
const kCell = { x: 2, y: 0, z: -1 };

type Part = [blockId: number, transform?: VoxelTransformOptions];

function makePartView(
  ...parts: Part[]
): VoxelView {
  const view = makeView({
    blocks: [
      makeBlockDef(kStair, "stair"),
      makeBlockDef(kSlabBeam, "slabBeam"),
      makeBlockDef(kSlabBottom, "slabBottom"),
      makeBlockDef(kSlabTop, "slabTop"),
      makeBlockDef(kRamp, "ramp")
    ]
  });
  for (const [blockId, transform] of parts) {
    view.document.world.placeVoxel(kLayer, {
      ...transform,
      position: kCell,
      blockId,
      merge: true
    });
  }

  return view;
}

function canMerge(
  view: VoxelView,
  [blockId, transform]: Part,
  position = kCell
): boolean {
  return view.canMergeVoxelPart(kLayer, position, {
    blockId,
    transform: VoxelTransform.pack(transform)
  });
}

function pick(
  view: VoxelView,
  [x, y, z]: [number, number, number],
  layerName = kLayer
) {
  return view.pickVoxelPart(layerName, kCell, {
    x: kCell.x + x,
    y: kCell.y + y,
    z: kCell.z + z
  });
}

describe("VoxelView.canMergeVoxelPart", () => {
  it("accepts only the shape that fills the rest of an unmerged cell", () => {
    const beam: Part = [kSlabBeam, { flipY: true }];
    const view = makePartView([kStair]);
    assert.equal(canMerge(view, beam), true);
    assert.equal(canMerge(view, [kSlabBeam]), false, "overlap");
    assert.equal(canMerge(view, [kSlabBottom, { flipY: true }]), false, "gap");
    assert.equal(canMerge(view, beam, { x: 1, y: 0, z: 0 }), false, "empty cell");
    assert.equal(canMerge(makePartView([kStair], beam), beam), false, "merged cell");
  });
});

describe("VoxelView.pickVoxelPart", () => {
  it("resolves a point to the half that contains it, up to the seam", () => {
    const slabs = makePartView([kSlabTop], [kSlabBottom]);
    for (const [y, blockId] of [
      [0.25, kSlabBottom],
      [0.4999, kSlabBottom],
      [0.5001, kSlabTop],
      [0.75, kSlabTop]
    ]) {
      assert.equal(pick(slabs, [0.3, y, 0.7])?.blockId, blockId, `y=${y}`);
    }
    const lower = { rotation: 1 };
    const upper = { rotation: 3, flipY: true };
    const ramps = makePartView([kRamp, lower], [kRamp, upper]);
    assert.deepEqual(pick(ramps, [0.9, 0.5, 0.1]), {
      blockId: kRamp,
      transform: VoxelTransform.pack(lower)
    });
    assert.deepEqual(pick(ramps, [0.1, 0.5, 0.9]), {
      blockId: kRamp,
      transform: VoxelTransform.pack(upper)
    });
  });

  it("returns the only shape of an unmerged cell, and null where there is none", () => {
    assert.equal(pick(makePartView([kSlabBottom]), [0.5, 0.75, 0.5])?.blockId, kSlabBottom);
    assert.equal(pick(makePartView(), [0.5, 0.5, 0.5]), null);
    assert.equal(pick(makePartView([kStair]), [0.5, 0.5, 0.5], "Missing"), null);
  });
});
