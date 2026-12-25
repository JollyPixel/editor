// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SchemaParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  BLOCKSET_KIND,
  blocksetAsset,
  BlocksetState,
  createVoxelMapFile,
  VOXEL_MAP_KIND,
  VoxelMapState
} from "#src/index.ts";

describe("ASSET_KINDS", () => {
  test("describes every kind it handles and passes each its options", () => {
    const handlers = ASSET_KINDS.handlers({
      blockset: { tileSize: 16 },
      voxelmap: { chunkSize: 8 }
    });
    const [blockset, voxelMap] = handlers.map((handler) => handler.create("asset-1"));

    for (const kinds of [handlers, ASSET_KINDS.handlers(), ASSET_KINDS.descriptors]) {
      assert.deepEqual(kinds.map(({ kind }) => kind), [BLOCKSET_KIND, VOXEL_MAP_KIND]);
    }
    assert.ok(blockset instanceof BlocksetState);
    assert.ok(voxelMap instanceof VoxelMapState);
    assert.equal(blockset.document.tileSize, 16);
    assert.equal(voxelMap.world.chunkSize, 8);
  });

  test("accepts only the JSON options of each handler", () => {
    const parser = new SchemaParser(ASSET_KINDS.optionsSchema);

    assert.ok(parser.parse({
      blockset: { tileSize: 16, defaultGrid: { x: 4, y: 4 } },
      voxelmap: { chunkSize: 8, regions: "xyz", singleDrawMaxFaces: 1_024 }
    }).ok);
    for (const options of [
      { blockset: { tileSize: 0 } },
      { blockset: { defaultGrid: { x: 4 } } },
      { blockset: { defaultGrid: { x: 0, y: 4 } } },
      { blockset: { defaultSize: { x: 128, y: 128 } } },
      { voxelmap: { chunkSize: 1.5 } },
      { voxelmap: { chunkSize: 20 } },
      { voxelmap: { regions: "diagonal" } },
      { voxelmap: { singleDrawMaxFaces: 1_025 } },
      { voxelmap: { layer: "Ground" } },
      { chunkSize: 8 }
    ]) {
      assert.ok(parser.parse(options).err, JSON.stringify(options));
    }
  });
});

test("createVoxelMapFile links the blocksets in slot order and opens one named layer", () => {
  const ground = { id: "ground", asset: blocksetAsset("blockset-ground") };
  const props = { id: "props", asset: blocksetAsset("blockset-props") };
  const linked = createVoxelMapFile({ chunkSize: 16, blocksets: [ground, props] });
  const named = createVoxelMapFile({ chunkSize: 8, layer: "Terrain" });

  assert.deepEqual([linked.chunkSize, named.chunkSize], [16, 8]);
  assert.deepEqual(linked.blocksets, [{ ...ground, slot: 0 }, { ...props, slot: 1 }]);
  assert.deepEqual(named.blocksets, []);
  assert.deepEqual(
    [linked, named].map(({ layers }) => layers.map(({ name }) => name)),
    [["Ground"], ["Terrain"]]
  );
});
