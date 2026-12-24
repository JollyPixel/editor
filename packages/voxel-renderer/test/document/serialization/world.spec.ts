// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  deserializeVoxelWorld,
  serializeBlocksetDefinition,
  serializeVoxelWorld,
  type VoxelLayerJSON
} from "../../../src/document/serialization/index.ts";
import { VoxelWorld, type VoxelEntry } from "../../../src/document/world/index.ts";
import { BlocksetList, type BlocksetDefinition } from "../../../src/document/blocksets/index.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeWorldDocument } from "../../helpers/worldDocument.ts";

// CONSTANTS
const kAtlas: BlocksetDefinition = {
  id: "atlas",
  src: "/atlas.png",
  tileSize: 16,
  cols: 4,
  rows: 4
};
const kMerged = {
  ...makeVoxelEntry(5, 3),
  partner: makeVoxelEntry(6, 0)
};

function serializeLayer(
  voxels: [x: number, y: number, z: number, entry: VoxelEntry][],
  chunkSize = 16
): VoxelLayerJSON {
  const world = new VoxelWorld(chunkSize);
  const layer = world.restoreLayer({ id: "ground", name: "Ground" });
  layer.position = { x: 16, y: 0, z: 0 };
  for (const [x, y, z, entry] of voxels) {
    layer.writeVoxelAt({ x: x + 16, y, z }, entry);
  }

  return serializeVoxelWorld(world).layers[0];
}

describe("voxel world round-trip", () => {
  it("restores every layer, id and voxel of a saved world", () => {
    const original = new VoxelWorld(16);
    const ground = original.addLayer("Ground", { properties: { biome: "forest" } });
    ground.position = { x: 32, y: 0, z: -16 };
    ground.writeVoxelAt({ x: 32, y: 0, z: 0 }, makeVoxelEntry(1, 0));
    ground.writeVoxelAt({ x: 37, y: 3, z: 2 }, makeVoxelEntry(2, 1));
    ground.writeVoxelAt({ x: 31, y: 0, z: -17 }, makeVoxelEntry(3, 2));
    ground.writeVoxelAt({ x: 33, y: 0, z: 0 }, kMerged);
    ground.anchor = true;
    const glass = original.addLayer("Glass", { compositing: "replace" });
    glass.visible = false;
    glass.writeVoxelAt({ x: 0, y: 0, z: 0 }, makeVoxelEntry(4, 0));
    original.objectLayers.add("Spawns");
    original.templates.createFromLayer("Ground", {
      name: "House",
      id: "house",
      properties: { tag: "home" }
    });

    const json = serializeVoxelWorld(original);
    const restored = new VoxelWorld(16);
    deserializeVoxelWorld(JSON.parse(JSON.stringify(json)), restored);
    assert.deepEqual(serializeVoxelWorld(restored), json);
    assert.deepEqual(restored.voxelAt({ x: 37, y: 3, z: 2 }), makeVoxelEntry(2, 1));
    assert.deepEqual(restored.voxelAt({ x: 33, y: 0, z: 0 }), kMerged);
    assert.deepEqual(
      restored.layers().map(({ name, visible, compositing, anchor }) => [name, visible, compositing, anchor]),
      [["Glass", false, "replace", false], ["Ground", true, "composite", true]]
    );
    assert.deepEqual(restored.findLayer("Ground")?.properties, { biome: "forest" });
    assert.deepEqual(restored.objectLayers.toArray(), original.objectLayers.toArray());
    const house = restored.templates.get("house");
    assert.ok(house);
    assert.deepEqual(house.properties, { tag: "home" });
    assert.equal([...house.localVoxels()].filter(([, , , , partner]) => partner !== -1).length, 1);

    const chunk = restored.findLayer("Ground")?.chunkAt(0, 0, 1);
    assert.ok(chunk);
    assert.equal(chunk.mayContain(0, 0, 0), true);
    assert.equal(chunk.mayContain(5, 3, 2), true);
    assert.equal(chunk.mayContain(6, 0, 0), false);
  });

  it("keeps the link of an asset blockset and the grid of a URL one", () => {
    const link = { id: "ground", slot: 3, asset: { id: "a1", kind: "blockset" } };
    const blocksets = new BlocksetList([{ ...link, tileSize: 32, cols: 8, rows: 8 }, kAtlas]);
    const json = serializeVoxelWorld(new VoxelWorld(16), { blocksets });
    assert.deepEqual(json.blocksets, [link, { ...kAtlas, slot: 0 }]);
    assert.deepEqual(serializeBlocksetDefinition(kAtlas), kAtlas);
    const restored = new BlocksetList();
    deserializeVoxelWorld(json, new VoxelWorld(16), { blocksets: restored });
    assert.deepEqual(restored.definitions(), json.blocksets);
  });
});

describe("serializeVoxelWorld", () => {
  it("writes an empty world without a block or material group table", () => {
    assert.deepEqual(
      serializeVoxelWorld(new VoxelWorld(16)),
      { ...makeWorldDocument(), objectLayers: [], templates: [] }
    );
  });

  it("writes scattered voxels as sparse cells in layer-local space", () => {
    const { palette, chunks } = serializeLayer([
      [3, 2, 1, kMerged],
      [1, 1, 0, makeVoxelEntry(5, 3)],
      [2, 1, 0, makeVoxelEntry(5, 3)]
    ]);
    assert.deepEqual(palette, [{ block: 5, transform: 3 }, { block: 6, transform: 0 }]);
    assert.deepEqual(chunks, [{
      at: [0, 0, 0],
      cells: [17, 0, 272],
      runs: [3, 1],
      partners: { cells: [291], runs: [1, 2] }
    }]);
  });

  it("writes a filled slab as dense runs", () => {
    const slab = Array.from({ length: 16 }, (_, cell): Parameters<typeof serializeLayer>[0][number] => {
      const x = cell % 4;

      return [x, 0, Math.floor(cell / 4), makeVoxelEntry(x < 2 ? 1 : 2)];
    });
    assert.deepEqual(serializeLayer(slab, 4).chunks, [{
      at: [0, 0, 0],
      runs: Array.from({ length: 4 }, () => [2, 1, 2, 2, 12, 0]).flat()
    }]);
  });

  it("writes the same layer whatever order the voxels were placed in", () => {
    const voxels: Parameters<typeof serializeLayer>[0] = [
      [40, 0, 0, makeVoxelEntry(3)],
      [0, 0, 0, makeVoxelEntry(9, 1)],
      [0, 20, -5, makeVoxelEntry(1)],
      [1, 0, 0, makeVoxelEntry(9, 1)]
    ];
    const layer = serializeLayer(voxels);
    assert.deepEqual(serializeLayer(voxels.toReversed()), layer);
    assert.deepEqual(layer.palette.map(({ block }) => block), [9, 1, 3], "most frequent first");
    assert.deepEqual(layer.chunks.map(({ at }) => at), [[0, 1, -1], [0, 0, 0], [2, 0, 0]]);
  });
});
