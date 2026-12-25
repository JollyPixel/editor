// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockUsageStore } from "../../../../src/features/blocks/usage/BlockUsageStore.ts";
import { createEditorMap } from "../../../helpers/editorMap.ts";
import {
  atlasTile,
  createBlock
} from "../../../helpers/blockSources.ts";
import {
  cell,
  fillLayer
} from "../../../helpers/voxels.ts";

function setup() {
  const document = new VoxelDocument({
    blocks: [createBlock({ defaultTexture: atlasTile(0) })]
  });
  const { world } = document;
  fillLayer(world, "Ground", { "0,0,0": 1, "1,0,0": 1 });
  const editorMap = createEditorMap(world);
  const usage = new BlockUsageStore({
    editorMap,
    source: new VoxelView(document).inspector.blocks
  });
  const changes: number[] = [];
  usage.on("change", ({ voxels }) => changes.push(voxels));

  return {
    world,
    editorMap,
    usage,
    changes
  };
}

describe("BlockUsageStore", () => {
  it("reads its source up front and forwards per-block and per-blockset usage", () => {
    const { usage } = setup();

    assert.equal(usage.stats.voxels, 2);
    assert.equal(usage.inspectUsage(1).voxels, 2);
    assert.deepEqual(usage.inspectBlocksetUsage("atlas").blocks, [1]);
  });

  it("coalesces a burst of document changes into one refresh, until disposed", async() => {
    const { world, editorMap, usage, changes } = setup();

    world.removeVoxel("Ground", { position: cell(0, 0, 0) });
    editorMap.emit("blockRegistryChanged", "added");
    editorMap.emit("reset");
    assert.deepEqual(changes, []);
    await Promise.resolve();
    assert.deepEqual(changes, [1]);
    assert.equal(usage.stats.voxels, 1);

    usage.dispose();
    editorMap.emit("reset");
    await Promise.resolve();
    assert.deepEqual(changes, [1]);
  });

  it("ignores redefinitions, which never change what voxels use", async() => {
    const { editorMap, changes } = setup();

    editorMap.emit("blockRegistryChanged", "redefined");
    editorMap.emit("blockRegistryChanged", "retiled");
    await Promise.resolve();

    assert.deepEqual(changes, []);
  });
});
