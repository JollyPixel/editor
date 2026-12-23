// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlocksetSlot } from "../../../src/document/blocksets/index.ts";
import {
  composeBlockId,
  resolveBlockDefinition
} from "../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

// CONSTANTS
const kStone = new BlocksetSlot({ id: "stone", slot: 3 });
const kBare = resolveBlockDefinition(makeBlockDef(1, "cube"));
const kGrouped = resolveBlockDefinition(makeBlockDef(5, "cube", {
  faceTextures: { top: { col: 1, row: 1 } },
  defaultTexture: { col: 2, row: 0 },
  materialGroup: "gold",
  blendGroup: "grass"
}));

describe("BlocksetSlot", () => {
  it("projects blocks under its id and localizes them back", () => {
    const projected = kStone.projectBlocks([kBare, kGrouped]);
    assert.deepEqual(projected, [
      {
        ...kBare,
        id: composeBlockId(3, 1),
        defaultTexture: { blocksetId: "stone", col: 0, row: 0 }
      },
      {
        ...kGrouped,
        id: composeBlockId(3, 5),
        defaultTexture: { blocksetId: "stone", col: 2, row: 0 },
        faceTextures: { top: { blocksetId: "stone", col: 1, row: 1 } },
        materialGroup: "stone/gold",
        blendGroup: "stone/grass"
      }
    ]);
    assert.deepEqual(projected.map((block) => kStone.localizeBlock(block)), [kBare, kGrouped]);
  });

  it("keeps a group another blockset projected", () => {
    const foreign = { ...kGrouped, materialGroup: "other/gold", blendGroup: "other/grass" };
    const local = kStone.localizeBlock(foreign);
    assert.deepEqual([local.materialGroup, local.blendGroup], ["other/gold", "other/grass"]);
    assert.equal(kStone.decodeLocalGroupId("other/gold"), null);
    assert.equal(kStone.localizeMaterialGroup({ id: "other/gold" }).id, "other/gold");
  });

  it("prefixes groups, and the groups a blend group excludes", () => {
    const gold = { id: "gold", metalness: 1 };
    const projected = kStone.projectMaterialGroup(gold);
    assert.deepEqual(projected, { id: "stone/gold", metalness: 1 });
    assert.deepEqual(kStone.localizeMaterialGroup(projected), gold);
    assert.deepEqual(
      kStone.projectBlendGroup({ id: "grass", exclude: ["sand"] }),
      { id: "stone/grass", exclude: ["stone/sand"] }
    );
    assert.deepEqual(kStone.projectBlendGroup({ id: "sand" }), { id: "stone/sand" });
  });

  it("owns the block ids of its slot alone", () => {
    assert.equal(kStone.ownsBlockId(composeBlockId(3, 9)), true);
    assert.equal(kStone.ownsBlockId(composeBlockId(2, 9)), false);
    assert.equal(new BlocksetSlot({ id: "base", slot: 0 }).ownsBlockId(9), true);
    assert.throws(() => new BlocksetSlot({ id: "stone", slot: 128 }), RangeError);
  });

  it("compares and serializes by id and slot", () => {
    assert.deepEqual(kStone.toJSON(), { id: "stone", slot: 3 });
    assert.equal(kStone.equals(new BlocksetSlot(kStone.toJSON())), true);
    assert.equal(kStone.equals(new BlocksetSlot({ id: "stone", slot: 2 })), false);
    assert.equal(kStone.equals(new BlocksetSlot({ id: "rock", slot: 3 })), false);
  });
});
