// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  deserializeVoxelWorld,
  serializeBlocksetDefinition,
  serializeVoxelWorld,
  VOXEL_WORLD_VERSION,
  type VoxelWorldJSON
} from "../../../src/document/serialization/index.ts";
import { VoxelWorld } from "../../../src/document/world/index.ts";
import { BlocksetList, type BlocksetDefinition } from "../../../src/document/blocksets/index.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";

// CONSTANTS
const kAtlas: BlocksetDefinition = {
  id: "atlas",
  src: "/atlas.png",
  tileSize: 16,
  cols: 4,
  rows: 4
};

const kMergedCell = {
  x: 33,
  y: 0,
  z: 0
};
const kMergedEntry = {
  ...makeVoxelEntry(1, 0),
  partner: makeVoxelEntry(5, 16)
};

function untrusted(
  document: object
): VoxelWorldJSON {
  return JSON.parse(JSON.stringify(document));
}

function makeRichWorld(): VoxelWorld {
  const world = new VoxelWorld(16);
  const ground = world.addLayer("Ground", {
    properties: { biome: "forest" }
  });
  ground.position = { x: 32, y: 0, z: -16 };
  ground.writeVoxelAt({ x: 32, y: 0, z: 0 }, makeVoxelEntry(1, 0));
  ground.writeVoxelAt({ x: 37, y: 3, z: 2 }, makeVoxelEntry(2, 1));
  ground.writeVoxelAt({ x: 31, y: 0, z: -17 }, makeVoxelEntry(3, 2));
  ground.writeVoxelAt(kMergedCell, kMergedEntry);
  ground.anchor = true;
  const glass = world.addLayer("Glass", { compositing: "replace" });
  glass.visible = false;
  glass.writeVoxelAt({ x: 0, y: 0, z: 0 }, makeVoxelEntry(4, 0));
  world.objectLayers.add("Spawns");
  world.templates.createFromLayer("Ground", {
    name: "House",
    id: "house",
    properties: { tag: "home" }
  });

  return world;
}

describe("voxel world round-trip", () => {
  it("restores every layer, id and voxel of a saved world", () => {
    const original = makeRichWorld();
    const json = serializeVoxelWorld(original);

    const restored = new VoxelWorld(16);
    deserializeVoxelWorld(untrusted(json), restored);

    assert.deepEqual(serializeVoxelWorld(restored), json);
    assert.deepEqual(restored.voxelAt({ x: 37, y: 3, z: 2 }), makeVoxelEntry(2, 1));
    assert.deepEqual(restored.voxelAt(kMergedCell), kMergedEntry);
    const houseTemplate = restored.templates.get("house");
    assert.ok(houseTemplate);
    assert.ok(
      [...houseTemplate.localVoxels()]
        .some(([, , , , partner]) => partner !== -1)
    );
    assert.equal(restored.findLayer("Glass")?.compositing, "replace");
    assert.equal(restored.findLayer("Ground")?.anchor, true);
    assert.equal(restored.findLayer("Glass")?.anchor, false);
    assert.deepEqual(restored.templates.get("house")?.properties, { tag: "home" });
  });

  it("widens the chunk bounds over every restored voxel", () => {
    const restored = new VoxelWorld(16);
    deserializeVoxelWorld(untrusted(serializeVoxelWorld(makeRichWorld())), restored);

    const chunk = restored.findLayer("Ground")?.chunkAt(0, 0, 1);
    assert.ok(chunk !== undefined);
    assert.equal(chunk.mayContain(0, 0, 0), true);
    assert.equal(chunk.mayContain(5, 3, 2), true);
    assert.equal(chunk.mayContain(6, 0, 0), false);
  });

  it("restores the blockset links with their slots", () => {
    const blocksets = new BlocksetList([
      { id: "ground", slot: 3, asset: { id: "a1", kind: "blockset" } },
      kAtlas
    ]);
    const json = serializeVoxelWorld(new VoxelWorld(16), { blocksets });

    const restored = new BlocksetList();
    deserializeVoxelWorld(untrusted(json), new VoxelWorld(16), {
      blocksets: restored
    });

    assert.deepEqual(
      restored.definitions().map(({ id, slot }) => [id, slot]),
      [["ground", 3], ["atlas", 0]]
    );
    assert.equal(restored.get("ground")?.tileSize, undefined);
    assert.equal(restored.get("atlas")?.tileSize, 16);
  });
});

describe("serializeBlocksetDefinition", () => {
  it("keeps only the link of an asset blockset", () => {
    assert.deepEqual(
      serializeBlocksetDefinition({
        id: "ground",
        slot: 2,
        asset: { id: "a1", kind: "blockset" },
        tileSize: 32,
        cols: 8,
        rows: 8
      }),
      {
        id: "ground",
        slot: 2,
        asset: { id: "a1", kind: "blockset" }
      }
    );
  });

  it("keeps the tile size and grid of a URL blockset", () => {
    assert.deepEqual(serializeBlocksetDefinition(kAtlas), kAtlas);
  });
});

describe("serializeVoxelWorld", () => {
  it("empty world serializes to the current version with empty layers", () => {
    const world = new VoxelWorld(16);
    const json = serializeVoxelWorld(world);

    assert.equal(json.version, VOXEL_WORLD_VERSION);
    assert.equal(json.chunkSize, 16);
    assert.deepEqual(json.layers, []);
    assert.deepEqual(json.blocksets, []);
  });

  it("writes no block or material group table", () => {
    const json = serializeVoxelWorld(new VoxelWorld(16));

    assert.deepEqual(
      Object.keys(json).sort(),
      ["blocksets", "chunkSize", "layers", "objectLayers", "templates", "version"]
    );
  });

  it("writes a lone voxel as one sparse chunk over the layer palette", () => {
    const world = new VoxelWorld(16);
    const layer = world.addLayer("Ground");
    layer.writeVoxelAt({ x: 3, y: 2, z: 1 }, makeVoxelEntry(5, 3));

    const { palette, chunks } = serializeVoxelWorld(world).layers[0];

    assert.deepEqual(palette, [{ block: 5, transform: 3 }]);
    assert.deepEqual(chunks, [{ at: [0, 0, 0], cells: [291], runs: [1, 1] }]);
  });

  it("writes the second shape of a merged cell as partner runs over the layer palette", () => {
    const world = new VoxelWorld(16);
    const layer = world.addLayer("Ground");
    layer.writeVoxelAt({ x: 3, y: 2, z: 1 }, {
      ...makeVoxelEntry(5, 3),
      partner: makeVoxelEntry(6, 0)
    });

    const { palette, chunks } = serializeVoxelWorld(world).layers[0];

    assert.deepEqual(palette, [
      { block: 5, transform: 3 },
      { block: 6, transform: 0 }
    ]);
    assert.deepEqual(chunks, [
      {
        at: [0, 0, 0],
        cells: [291],
        runs: [1, 1],
        partners: { cells: [291], runs: [1, 2] }
      }
    ]);
  });

  it("lists the most frequent voxel first in the palette", () => {
    const world = new VoxelWorld(16);
    const layer = world.addLayer("Ground");
    layer.writeVoxelAt({ x: 0, y: 0, z: 0 }, makeVoxelEntry(2));
    for (let x = 1; x < 4; x++) {
      layer.writeVoxelAt({ x, y: 0, z: 0 }, makeVoxelEntry(9, 1));
    }

    assert.deepEqual(serializeVoxelWorld(world).layers[0].palette, [
      { block: 9, transform: 1 },
      { block: 2, transform: 0 }
    ]);
  });

  it("writes a filled slab as dense runs", () => {
    const world = new VoxelWorld(4);
    const layer = world.addLayer("Ground");
    for (let x = 0; x < 4; x++) {
      for (let z = 0; z < 4; z++) {
        layer.writeVoxelAt({ x, y: 0, z }, makeVoxelEntry(x < 2 ? 1 : 2));
      }
    }

    assert.deepEqual(serializeVoxelWorld(world).layers[0].chunks, [{
      at: [0, 0, 0],
      runs: [
        2, 1, 2, 2, 12, 0,
        2, 1, 2, 2, 12, 0,
        2, 1, 2, 2, 12, 0,
        2, 1, 2, 2, 12, 0
      ]
    }]);
  });

  it("stores chunks in layer-local space", () => {
    const world = new VoxelWorld(16);
    const layer = world.addLayer("Ground");
    layer.position = { x: 16, y: 0, z: 0 };
    layer.writeVoxelAt({ x: 16, y: 0, z: 0 }, makeVoxelEntry(1));

    const json = serializeVoxelWorld(world);

    assert.deepEqual(json.layers[0].chunks, [
      { at: [0, 0, 0], cells: [0], runs: [1, 1] }
    ]);
  });

  it("writes the same document whatever order the voxels were placed in", () => {
    const entries: [number, number, number, number][] = [
      [40, 0, 0, 3],
      [0, 0, 0, 2],
      [0, 20, -5, 1],
      [1, 0, 0, 2]
    ];
    const forward = new VoxelWorld(16);
    const backward = new VoxelWorld(16);
    const a = forward.restoreLayer({ id: "ground", name: "Ground" });
    const b = backward.restoreLayer({ id: "ground", name: "Ground" });
    for (const [x, y, z, block] of entries) {
      a.writeVoxelAt({ x, y, z }, makeVoxelEntry(block));
    }
    for (const [x, y, z, block] of [...entries].reverse()) {
      b.writeVoxelAt({ x, y, z }, makeVoxelEntry(block));
    }

    assert.deepEqual(serializeVoxelWorld(backward), serializeVoxelWorld(forward));
  });
});
