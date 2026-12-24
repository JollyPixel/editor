// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  deserializeVoxelWorld,
  InvalidVoxelWorldError,
  serializeVoxelWorld,
  type VoxelWorldJSON
} from "../../../src/document/serialization/index.ts";
import {
  voxelBlockId,
  VoxelWorld,
  type VoxelLayer,
  type VoxelTemplate
} from "../../../src/document/world/index.ts";
import { BlocksetList } from "../../../src/document/blocksets/index.ts";
import { makeLayerDocument, makeWorldDocument } from "../../helpers/worldDocument.ts";

function restore(
  fields: object,
  blocksets?: BlocksetList
): VoxelWorld {
  const world = new VoxelWorld(16);
  world.addLayer("Existing");
  const document: VoxelWorldJSON = JSON.parse(JSON.stringify({ ...makeWorldDocument(), ...fields }));
  deserializeVoxelWorld(document, world, { blocksets });

  return world;
}

function localBlocks(
  source: VoxelLayer | VoxelTemplate
): number[][] {
  return Array.from(
    source.localVoxels(),
    ([x, y, z, packed]) => [x, y, z, voxelBlockId(packed)]
  ).sort((a, b) => a[3] - b[3]);
}

describe("deserializeVoxelWorld", () => {
  it("replaces the layers and blockset links the world held", () => {
    const blocksets = new BlocksetList([{ id: "atlas", src: "/atlas.png", tileSize: 16 }]);
    const ground = { id: "ground", asset: { id: "a1", kind: "blockset" } };
    assert.deepEqual(restore({ blocksets: [ground] }, blocksets).layers(), []);
    assert.deepEqual([...blocksets.ids()], ["ground"]);
    restore({}, blocksets);
    assert.equal(blocksets.size, 0);
  });

  it("defaults compositing and ignores retired or unknown fields", () => {
    const world = restore({
      layers: [{
        ...makeLayerDocument(),
        opacity: 0.5,
        chunks: [{ at: [0, 0, 0], cells: [0], runs: [1, 1], lod: 2 }]
      }]
    });
    assert.equal(world.findLayer("Ground")?.compositing, "composite");
    assert.equal(world.voxelAt({ x: 0, y: 0, z: 0 })?.blockId, 1);
    assert.equal("opacity" in serializeVoxelWorld(world).layers[0], false);
  });

  it("stacks layers by their saved rank and renumbers them densely", () => {
    const world = restore({
      layers: [
        makeLayerDocument({ id: "ground", name: "Ground", rank: "2" }),
        makeLayerDocument({ id: "top", name: "Top", rank: "7" })
      ]
    });
    assert.deepEqual(
      world.layers().map(({ name, order }) => [name, order]),
      [["Top", 1], ["Ground", 0]]
    );
  });

  it("adopts the chunk size the document was saved with", () => {
    const world = restore({
      chunkSize: 8,
      layers: [makeLayerDocument({
        palette: [1, 2, 3, 4].map((block) => {
          return { block, transform: 0 };
        }),
        chunks: [
          { at: [0, 0, 0], cells: [0, 6], runs: [2, 1] },
          { at: [1, 0, 0], cells: [3], runs: [1, 3], partners: { cells: [3], runs: [1, 2] } },
          { at: [1, 1, -1], cells: [463], runs: [1, 4] }
        ]
      })]
    });
    const layer = world.findLayer("Ground");
    assert.ok(layer);
    assert.equal(layer.chunkCount, 3);
    assert.deepEqual(
      localBlocks(layer),
      [[0, 0, 0, 1], [7, 0, 0, 1], [11, 0, 0, 2], [15, 9, -1, 4]]
    );
    assert.equal(world.voxelAt({ x: 11, y: 0, z: 0 })?.partner?.blockId, 3, "ordered by block");
    assert.equal(world.chunkSize, 8);
    assert.equal(serializeVoxelWorld(world).chunkSize, 8);
  });

  it("reads a template in the chunk size it was saved with", () => {
    const world = restore({
      templates: [{
        id: "t1",
        name: "Pair",
        pivot: { x: 5, y: 0, z: 0 },
        chunkSize: 4,
        palette: [{ block: 1, transform: 0 }, { block: 2, transform: 5 }],
        chunks: [
          { at: [0, 0, 0], cells: [0], runs: [1, 1] },
          { at: [1, 0, 0], cells: [37], runs: [1, 2] }
        ]
      }]
    });
    const template = world.templates.get("t1");
    assert.ok(template);
    assert.deepEqual(localBlocks(template), [[0, 0, 0, 1], [5, 1, 2, 2]]);
    assert.deepEqual(template.pivot, { x: 5, y: 0, z: 0 });
    assert.equal(serializeVoxelWorld(world).templates?.[0].chunkSize, 16);
  });

  it("leaves the world and blocksets untouched when the document is invalid", () => {
    const world = new VoxelWorld(16);
    world.addLayer("Existing");
    const blocksets = new BlocksetList([{ id: "atlas", src: "/atlas.png", tileSize: 16 }]);
    const document = makeWorldDocument({
      chunkSize: 32,
      layers: [makeLayerDocument({
        chunks: [{ at: [1024, 0, 0], cells: [0], runs: [1, 1] }]
      })]
    });
    assert.throws(
      () => deserializeVoxelWorld(document, world, { blocksets }),
      InvalidVoxelWorldError
    );
    assert.equal(world.chunkSize, 16);
    assert.deepEqual(world.layers().map(({ name }) => name), ["Existing"]);
    assert.equal(blocksets.has("atlas"), true);
  });
});
