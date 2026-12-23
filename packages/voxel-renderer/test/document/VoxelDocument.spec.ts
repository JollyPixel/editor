// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelDocument } from "../../src/document/VoxelDocument.ts";
import type { VoxelCommand } from "../../src/document/commands/index.ts";
import { makeAtlasDef } from "../helpers/atlas.ts";
import { makeBlockDef } from "../helpers/blocks.ts";
import { makeLogger } from "../helpers/fakes.ts";
import {
  CHUNK_SIZE,
  CUBE_ID,
  LEAVES_ID
} from "../helpers/ids.ts";
import { flatPatch } from "../helpers/voxelPatch.ts";
import { layerNames } from "../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kGold = {
  id: "gold",
  roughness: 1,
  metalness: 1,
  emissive: "#000000",
  emissiveIntensity: 1,
  normalScale: 1,
  lightLevel: 0
};

function makeDocument(
  ...layers: string[]
) {
  const events: string[] = [];
  const commands: VoxelCommand[] = [];
  const document = new VoxelDocument({
    chunkSize: CHUNK_SIZE,
    layers,
    blocks: [makeBlockDef(CUBE_ID, "cube", { name: "Cube" })],
    blocksets: [makeAtlasDef()]
  });
  document.on("command", (command, { origin, redefinition, clientId }) => {
    events.push([origin, command.action, redefinition, clientId].filter(Boolean).join(" "));
    commands.push(command);
  });
  document.on("loaded", () => events.push("loaded"));

  return { document, events, commands };
}

describe("VoxelDocument commands", () => {
  it("defaults to chunks of 16 and reports its initial layers to onCommand", () => {
    const actions: string[] = [];
    const document = new VoxelDocument({
      layers: ["Ground"],
      onCommand: ({ action }, { origin }) => actions.push(`${origin} ${action}`)
    });
    assert.equal(document.chunkSize, 16);
    assert.deepEqual(actions, ["local added"]);
  });

  it("report the origin and peer they were applied with, once each", () => {
    const { document, events } = makeDocument("Ground", "Top");
    const [, { id: layerId, rank }] = document.world.layers();
    const remote: VoxelCommand[] = [
      {
        action: "added",
        layerId: "remote",
        metadata: { name: "Remote", rank: "k", options: {} }
      },
      { action: "voxels-patched", layerId, metadata: flatPatch([5, 0, 5, 1, 0]) },
      { action: "layer-moved", layerId, metadata: { rank: "z" } }
    ];
    for (const command of remote) {
      assert.equal(document.applyCommand(command, { origin: "remote", clientId: "bob" }), true);
    }
    const unchanged: VoxelCommand = { action: "layer-moved", layerId, metadata: { rank: "z" } };
    assert.notEqual(rank, "z");
    assert.equal(document.applyCommand(unchanged, { origin: "remote" }), false);
    document.world.placeVoxel("Ground", { position: kOrigin, blockId: CUBE_ID });
    assert.equal(document.addBlockset(makeAtlasDef({ id: "stone" })), true);
    assert.equal(document.addBlockset(makeAtlasDef()), false);
    assert.equal(document.removeBlockset("unknown"), false);
    assert.deepEqual(events, [
      "remote added bob",
      "remote voxels-patched bob",
      "remote layer-moved bob",
      "local voxels-patched",
      "local blockset-added"
    ]);
  });

  it("tell what each block definition changed, and carry it resolved", () => {
    const { document, events, commands } = makeDocument();
    const leaves = makeBlockDef(LEAVES_ID, "cube", { name: "Leaves" });
    document.defineBlocks([]);
    document.defineBlocks([makeBlockDef(LEAVES_ID, "cube"), leaves]);
    assert.deepEqual(commands[1], {
      action: "block-defined",
      block: document.blocks.get(LEAVES_ID)
    });
    assert.equal(document.blocks.get(LEAVES_ID)?.defaultTexture?.blocksetId, "atlas");
    document.defineBlock({ ...leaves, defaultTexture: { col: 2, row: 0 } });
    document.moveBlock(LEAVES_ID, -5);
    assert.deepEqual(events, [
      "local block-defined added",
      "local block-defined metadata",
      "local block-defined tiles",
      "local block-moved"
    ]);
    assert.deepEqual(commands.at(-1), {
      action: "block-moved",
      blockId: LEAVES_ID,
      toIndex: 0
    });
  });

  it("carry a normalized group, or nothing for an invalid one", () => {
    const { document, commands } = makeDocument();
    assert.equal(document.defineMaterialGroup({ id: "gold", metalness: 3 }), false);
    assert.equal(document.removeMaterialGroup("gold"), false);
    assert.equal(document.defineMaterialGroup({ id: "gold", metalness: 1 }), true);
    assert.deepEqual(commands, [{ action: "material-group-defined", group: kGold }]);
  });

  it("stop once it is disposed", () => {
    const { document, events } = makeDocument("Ground");
    document.dispose();
    document.world.addLayer("Late");
    document.addBlockset(makeAtlasDef());
    assert.deepEqual(events, []);
  });
});

describe("VoxelDocument block lookup", () => {
  it("joins a voxel to its block, absent for air and an unregistered block", () => {
    const { document } = makeDocument("Ground");
    const properties = { hardness: 1, flammable: true };
    document.defineBlock(makeBlockDef(LEAVES_ID, "cube", { name: "Leaves", properties }));
    document.world.placeVoxel("Ground", { position: kOrigin, blockId: LEAVES_ID });
    assert.equal(document.blockAt(kOrigin)?.name, "Leaves");
    assert.deepEqual(document.blockPropertiesAt(kOrigin), properties);
    document.removeBlock(LEAVES_ID);
    for (const position of [kOrigin, { x: 9, y: 9, z: 9 }]) {
      assert.equal(document.blockAt(position), undefined);
      assert.equal(document.blockPropertiesAt(position), undefined);
    }
  });
});

describe("VoxelDocument load", () => {
  it("replaces the world and blocksets quietly, keeping blocks and groups", () => {
    const { document: source } = makeDocument("Ground");
    source.world.placeVoxel("Ground", { position: kOrigin, blockId: CUBE_ID });
    source.addBlockset(makeAtlasDef({ id: "later" }));
    const saved = source.save();
    assert.deepEqual(saved.blocksets.map(({ id }) => id), ["atlas", "later"]);
    assert.equal("materialGroups" in saved, false);

    const { document, events } = makeDocument("Old");
    document.defineBlock(makeBlockDef(9, "cube"));
    document.defineMaterialGroup(kGold);
    events.length = 0;
    document.load(saved, { blocksets: [makeAtlasDef({ id: "stone" })] });
    assert.deepEqual(events, ["loaded"]);
    assert.deepEqual(layerNames(document.world), ["Ground"]);
    assert.equal(document.blockAt(kOrigin)?.name, "Cube");
    assert.deepEqual(Array.from(document.blocksets, ({ id }) => id), ["atlas", "later", "stone"]);
    assert.equal(document.blocks.has(9), true);
    assert.deepEqual(document.materialGroups.toJSON(), [kGold]);
  });

  it("merges every layer except the kept ones, warning about an unknown one", () => {
    const { document: source } = makeDocument("Base", "Ground", "Water", "Top");
    const warnings: string[] = [];
    const document = new VoxelDocument({ chunkSize: CHUNK_SIZE, logger: makeLogger(warnings) });
    document.load(source.save(), { mergeLayers: { except: ["Water"] } });
    assert.deepEqual(layerNames(document.world), ["Top", "Water", "Base"]);
    assert.deepEqual(warnings, []);
    document.load(source.save(), { mergeLayers: { except: ["Lava"] } });
    assert.deepEqual(layerNames(document.world), ["Base"]);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /'Lava'/);
    document.load(source.save(), { mergeLayers: true });
    assert.deepEqual(layerNames(document.world), ["Base"]);
  });
});
