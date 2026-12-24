// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelView } from "../../../src/view/VoxelView.ts";
import { createView, placeCube } from "../../helpers/view.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

// CONSTANTS
const kGrass = 1;
const kStone = 2;
const kUnused = 3;
const kDeleted = 9;

function makeInspectedView(): VoxelView {
  const view = createView({
    chunkSize: 4,
    layers: ["Ground", "Top", "Empty"],
    blocks: [
      makeBlockDef(kGrass, "cube", {
        defaultTexture: { col: 0, row: 0, blocksetId: "terrain" }
      }),
      makeBlockDef(kStone, "cube", {
        defaultTexture: { col: 1, row: 0, blocksetId: "terrain" },
        faceTextures: { top: { col: 0, row: 0, blocksetId: "props" } }
      }),
      makeBlockDef(kUnused, "cube", {
        defaultTexture: { col: 2, row: 0, blocksetId: "props" }
      }),
      makeBlockDef(kDeleted, "cube")
    ]
  });
  for (let x = 0; x < 5; x++) {
    placeCube(view, "Ground", { x, y: 0, z: 0 }, kGrass);
  }
  placeCube(view, "Top", { x: 0, y: 1, z: 0 }, kStone);
  placeCube(view, "Top", { x: 1, y: 1, z: 0 }, kDeleted);
  view.document.blocks.unregister(kDeleted);

  return view;
}

describe("VoxelBlockInspector", () => {
  it("counts voxels per layer and block, with unused and orphan blocks", () => {
    const empty = createView({ blocks: [makeBlockDef(kGrass, "cube")] });
    assert.deepEqual(empty.inspector.blocks.stats, {
      voxels: 0,
      layers: [],
      blocks: new Map(),
      unusedBlocks: [kGrass],
      orphanBlocks: [],
      orphanVoxels: 0
    });
    const { layers, ...stats } = makeInspectedView().inspector.blocks.stats;
    assert.deepEqual(stats, {
      voxels: 7,
      blocks: new Map([[kGrass, 5], [kStone, 1], [kDeleted, 1]]),
      unusedBlocks: [kUnused],
      orphanBlocks: [kDeleted],
      orphanVoxels: 1
    });
    assert.deepEqual(new Set(layers), new Set([
      { layerName: "Empty", voxels: 0, chunks: 0 },
      { layerName: "Ground", voxels: 5, chunks: 2 },
      { layerName: "Top", voxels: 2, chunks: 1 }
    ]));
  });

  it("reports the blocks and voxels referencing a blockset", () => {
    const { blocks } = makeInspectedView().inspector;
    for (const [blocksetId, ids, voxels] of [
      ["terrain", [kGrass, kStone], 6],
      ["props", [kStone, kUnused], 1],
      ["missing", [], 0]
    ] as const) {
      assert.deepEqual(blocks.inspectBlocksetUsage(blocksetId), {
        blocksetId,
        blocks: ids,
        voxels
      });
    }
  });

  it("follows the usage of a block through edits and a loaded world", () => {
    const view = makeInspectedView();
    const { blocks } = view.inspector;
    assert.deepEqual(blocks.inspectUsage(kUnused), {
      blockId: kUnused,
      voxels: 0,
      layers: []
    });
    view.document.world.removeVoxel("Ground", { position: { x: 0, y: 0, z: 0 } });
    const loaded = createView({ chunkSize: 4 });
    loaded.load(view.document.save());
    assert.equal(loaded.inspector.blocks.stats.voxels, 6);
    for (const inspector of [blocks, loaded.inspector.blocks]) {
      assert.deepEqual(inspector.inspectUsage(kGrass), {
        blockId: kGrass,
        voxels: 4,
        layers: [{ layerName: "Ground", voxels: 4 }]
      });
    }
  });
});
