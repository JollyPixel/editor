// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelRotation,
  VoxelTransform
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  createPartGhost,
  resolveGhostTarget,
  type GhostTarget,
  type GhostTargetOptions
} from "../../../../src/features/painting/model/ghostTarget.ts";
import type { VoxelPaint } from "../../../../src/features/painting/model/BrushStroke.ts";
import { cell } from "../../../helpers/voxels.ts";

// CONSTANTS
const kPlace = cell(0, 1, 0);
const kRemove = cell(0, 0, 0);
const kPaint: VoxelPaint = {
  blockId: 3,
  rotation: VoxelRotation.CCW90,
  flipY: true
};
const kFrozenPaint: VoxelPaint = {
  blockId: 7,
  rotation: VoxelRotation.Deg180,
  flipY: false
};

function ghost(
  position: GhostTarget["position"],
  { blockId, ...transform } = kPaint,
  overlay = false
): GhostTarget {
  return {
    position,
    blockId,
    transform: new VoxelTransform(transform),
    overlay
  };
}

describe("resolveGhostTarget", () => {
  const cases: [string, Partial<GhostTargetOptions>, GhostTarget | null][] = [
    ["puts the ghost on the place cell with the brush orientation", {}, ghost(kPlace)],
    [
      "overlays the aimed block in replace mode",
      { mode: "replace" },
      ghost(kRemove, kPaint, true)
    ],
    [
      "keeps the frozen stroke orientation over the camera one",
      { aim: null, stroke: { center: kPlace, paint: kFrozenPaint } },
      ghost(kPlace, kFrozenPaint)
    ],
    [
      "overlays a cell the stroke already painted",
      { stroke: { center: kRemove, paint: kPaint } },
      ghost(kRemove, kPaint, true)
    ],
    ["shows nothing for a brush larger than one voxel", { size: 2 }, null],
    ["shows nothing without an aim", { aim: null }, null],
    ["skips an occupied place cell", { occupied: () => true }, null],
    ["skips an empty replace cell", { mode: "replace", occupied: () => false }, null],
    [
      "shows nothing during a remove stroke",
      { stroke: { center: kRemove, paint: undefined } },
      null
    ]
  ];

  for (const [title, options, expected] of cases) {
    test(title, () => {
      assert.deepEqual(
        resolveGhostTarget({
          size: 1,
          mode: "build",
          aim: {
            place: kPlace,
            remove: kRemove
          },
          stroke: null,
          paint: kPaint,
          occupied: ({ y }) => y === 0,
          ...options
        }),
        expected
      );
    });
  }
});

describe("createPartGhost", () => {
  test("overlays a placed part with its own block and transform", () => {
    const { blockId, ...transform } = kPaint;

    assert.deepEqual(
      createPartGhost(kRemove, {
        blockId,
        transform: new VoxelTransform(transform).packed
      }),
      ghost(kRemove, kPaint, true)
    );
  });
});
