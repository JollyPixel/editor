// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlocksetDocument,
  BlocksetLink,
  BlocksetSlot
} from "../../../src/document/blocksets/index.ts";
import { composeBlockId } from "../../../src/document/blocks/index.ts";
import { VoxelDocument } from "../../../src/document/VoxelDocument.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

function linkTerrain(
  slot: number,
  document = new VoxelDocument()
) {
  const blockset = new BlocksetDocument({
    tileSize: 16,
    blocks: [
      makeBlockDef(1, "cube", { materialGroup: "soft", blendGroup: "meadow" }),
      makeBlockDef(2, "cube", { defaultTexture: { col: 1, row: 0 } })
    ],
    materialGroups: [{ id: "soft", roughness: 0.5 }],
    blendGroups: [{ id: "meadow", exclude: ["rock"] }]
  });
  const link = new BlocksetLink({
    document,
    blockset,
    slot: new BlocksetSlot({ id: "terrain", slot })
  });

  return { document, blockset, link };
}

function blockIds(
  { blocks }: VoxelDocument | BlocksetDocument
): number[] {
  return Array.from(blocks, (block) => block.id);
}

describe("BlocksetLink projection", () => {
  it("projects the blockset blocks and groups under its slot, and drops them on dispose", () => {
    const document = new VoxelDocument({
      blocks: [makeBlockDef(composeBlockId(3, 1), "cube")],
      materialGroups: [{ id: "other/soft" }],
      blendGroups: [{ id: "other/meadow" }]
    });
    const before = blockIds(document);
    const { link } = linkTerrain(2, document);
    const [grassId, stoneId] = [composeBlockId(2, 1), composeBlockId(2, 2)];
    const grass = document.blocks.get(grassId);
    assert.deepEqual(blockIds(document), [...before, grassId, stoneId]);
    assert.deepEqual(grass?.defaultTexture, { col: 0, row: 0, blocksetId: "terrain" });
    assert.equal(grass?.materialGroup, "terrain/soft");
    assert.equal(grass?.blendGroup, "terrain/meadow");
    assert.equal(document.materialGroups.get("terrain/soft")?.roughness, 0.5);
    assert.deepEqual(document.blendGroups.get("terrain/meadow")?.exclude, ["terrain/rock"]);
    link.dispose();
    link.blockset.defineBlock(makeBlockDef(3, "cube"));
    link.blockset.clear();
    assert.deepEqual(blockIds(document), before);
    assert.deepEqual([...document.materialGroups.ids()], ["other/soft"]);
    assert.deepEqual(Array.from(document.blendGroups, ({ id }) => id), ["other/meadow"]);
  });

  it("mirrors every blockset command", () => {
    const { document, blockset } = linkTerrain(1);
    blockset.defineBlock(makeBlockDef(3, "cube"));
    blockset.removeBlock(1);
    blockset.moveBlock(3, 0);
    blockset.defineMaterialGroup({ id: "hard", metalness: 1 });
    blockset.removeMaterialGroup("soft");
    blockset.defineBlendGroup({ id: "beach", width: 6 });
    blockset.removeBlendGroup("meadow");
    blockset.resizeTiles(32);
    assert.deepEqual(blockIds(document), [composeBlockId(1, 3), composeBlockId(1, 2)]);
    assert.deepEqual(
      document.blocks.get(composeBlockId(1, 2))?.defaultTexture,
      { col: 0.5, row: 0, size: 16, blocksetId: "terrain" }
    );
    assert.deepEqual([...document.materialGroups.ids()], ["terrain/hard"]);
    assert.equal(document.materialGroups.get("terrain/hard")?.metalness, 1);
    assert.equal(document.blendGroups.has("terrain/meadow"), false);
    assert.equal(document.blendGroups.get("terrain/beach")?.width, 6);
  });

  it("drops what a reloaded blockset no longer holds", () => {
    const { document, blockset } = linkTerrain(1);
    blockset.load({
      tileSize: 16,
      blocks: new BlocksetDocument({ blocks: [makeBlockDef(2, "ramp")] }).toJSON().blocks,
      materialGroups: [{ id: "hard" }]
    });
    assert.deepEqual(blockIds(document), [composeBlockId(1, 2)]);
    assert.equal(document.blocks.get(composeBlockId(1, 2))?.shapeId, "ramp");
    assert.deepEqual([...document.materialGroups.ids()], ["terrain/hard"]);
    assert.equal(document.blendGroups.size, 0);
  });
});

describe("BlocksetLink edits", () => {
  it("write world blocks and groups back into the blockset in its own space", () => {
    const { document, blockset, link } = linkTerrain(2);
    const id = composeBlockId(2, 3);
    assert.equal(link.nextBlockId, id);
    assert.equal(link.defineBlock(makeBlockDef(id, "cube", {
      materialGroup: "terrain/wet",
      defaultTexture: { col: 1, row: 1, blocksetId: "terrain" }
    })), true);
    assert.equal(link.defineMaterialGroup({ id: "terrain/wet", roughness: 0.2 }), true);
    assert.deepEqual(blockset.blocks.get(3)?.defaultTexture, { col: 1, row: 1 });
    assert.equal(blockset.blocks.get(3)?.materialGroup, "wet");
    assert.equal(blockset.materialGroups.get("wet")?.roughness, 0.2);
    assert.equal(document.blocks.get(id)?.materialGroup, "terrain/wet");
    assert.equal(document.materialGroups.get("terrain/wet")?.roughness, 0.2);
    assert.equal(link.removeBlock(id), true);
    assert.equal(link.removeMaterialGroup("other/wet"), false);
    assert.equal(link.removeMaterialGroup("terrain/wet"), true);
    assert.equal(document.blocks.has(id), false);
    assert.equal(document.materialGroups.has("terrain/wet"), false);
  });

  it("rename a world material group and re-project its blocks", () => {
    const { document, blockset, link } = linkTerrain(2);
    assert.equal(link.renameMaterialGroup("terrain/soft", "other/hard"), false);
    assert.equal(link.renameMaterialGroup("terrain/soft", "terrain/hard"), true);
    assert.equal(blockset.blocks.get(1)?.materialGroup, "hard");
    assert.equal(document.blocks.get(composeBlockId(2, 1))?.materialGroup, "terrain/hard");
    assert.equal(document.materialGroups.get("terrain/hard")?.roughness, 0.5);
    assert.equal(document.materialGroups.has("terrain/soft"), false);
  });

  it("map a world position onto the blockset order when moving a block", () => {
    const document = new VoxelDocument({ blocks: [makeBlockDef(composeBlockId(1, 1), "cube")] });
    const { blockset, link } = linkTerrain(2, document);
    link.defineBlock(makeBlockDef(composeBlockId(2, 3), "cube"));
    for (const [localId, toIndex, order] of [
      [3, 1, [3, 1, 2]],
      [3, 3, [1, 2, 3]],
      [2, 1, [2, 1, 3]]
    ] as const) {
      assert.equal(link.moveBlock(composeBlockId(2, localId), toIndex), true);
      assert.deepEqual(blockIds(blockset), order, `${localId} to ${toIndex}`);
      assert.deepEqual(
        blockIds(document).filter((id) => link.slot.ownsBlockId(id)),
        order.map((id) => composeBlockId(2, id)),
        `${localId} to ${toIndex}`
      );
    }
  });
});
