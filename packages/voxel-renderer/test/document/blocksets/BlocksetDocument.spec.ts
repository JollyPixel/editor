// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlocksetDocument,
  isTileSize,
  MAX_TILE_SIZE,
  type BlocksetDocumentJSON
} from "../../../src/document/blocksets/index.ts";
import { resolveBlockDefinition } from "../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

function recordEmissions(
  document: BlocksetDocument
): string[] {
  const emissions: string[] = [];
  document.on("command", ({ action }, { origin }) => emissions.push(`${origin} ${action}`));

  return emissions;
}

function blockIds(
  document: BlocksetDocument
): number[] {
  return Array.from(document.blocks, ({ id }) => id);
}

describe("isTileSize", () => {
  it("accepts integers from 1 to MAX_TILE_SIZE", () => {
    assert.deepEqual([1, 24, MAX_TILE_SIZE].filter(isTileSize), [1, 24, MAX_TILE_SIZE]);
    assert.deepEqual([0, -16, 1.5, MAX_TILE_SIZE + 1, "16", NaN, undefined].filter(isTileSize), []);
  });
});

describe("BlocksetDocument", () => {
  it("strips the blockset id from the tiles of a block, local or remote", () => {
    const document = new BlocksetDocument();
    const emissions = recordEmissions(document);
    const block = resolveBlockDefinition(makeBlockDef(3, "cube", {
      faceTextures: { top: { blocksetId: "world", col: 1, row: 1 } },
      defaultTexture: { blocksetId: "world", col: 2, row: 0 }
    }));
    assert.equal(document.defineBlock(block), true);
    assert.equal(document.applyCommand(
      { action: "block-defined", block: { ...block, id: 4 } },
      { origin: "remote" }
    ), true);
    for (const id of [3, 4]) {
      assert.deepEqual(document.blocks.get(id)?.defaultTexture, { col: 2, row: 0 });
      assert.deepEqual(document.blocks.get(id)?.faceTextures, { top: { col: 1, row: 1 } });
    }
    assert.deepEqual(emissions, ["local block-defined", "remote block-defined"]);
  });

  it("edits blocks and groups, emitting only the commands that changed it", () => {
    const document = new BlocksetDocument({
      blocks: [makeBlockDef(1, "cube"), makeBlockDef(2, "cube")]
    });
    const emissions = recordEmissions(document);
    const edits: [edit: () => boolean, action: string][] = [
      [() => document.moveBlock(2, 0), "block-moved"],
      [() => document.removeBlock(1), "block-removed"],
      [() => document.defineMaterialGroup({ id: "gold", metalness: 1 }), "material-group-defined"],
      [() => document.defineBlendGroup({ id: "grass", width: 3 }), "blend-group-defined"]
    ];
    for (const [edit, action] of edits) {
      assert.equal(edit(), true, action);
      assert.equal(edit(), false, action);
    }
    assert.deepEqual(emissions, edits.map(([, action]) => `local ${action}`));
    assert.deepEqual(blockIds(document), [2]);
    assert.equal(document.materialGroups.get("gold")?.metalness, 1);
    assert.equal(document.blendGroups.get("grass")?.width, 3);
    assert.equal(document.removeMaterialGroup("gold"), true);
    assert.equal(document.removeBlendGroup("grass"), true);
    assert.deepEqual([document.materialGroups.size, document.blendGroups.size], [0, 0]);
  });

  it("renames a material group with its finish and every block naming it", () => {
    const document = new BlocksetDocument({
      blocks: ["wet", "wet", "dry"].map(
        (materialGroup, index) => makeBlockDef(index + 1, "cube", { materialGroup })
      ),
      materialGroups: [{ id: "wet", roughness: 0.2 }]
    });
    const emissions = recordEmissions(document);
    for (const [from, to] of [["wet", "dry"], ["wet", ""], ["missing", "soaked"]]) {
      assert.equal(document.renameMaterialGroup(from, to), false, `${from} to ${to}`);
    }
    assert.equal(document.renameMaterialGroup("wet", "soaked"), true);
    assert.equal(document.renameMaterialGroup("dry", "arid"), true, "named only by its blocks");
    assert.deepEqual(
      Array.from(document.blocks, (block) => block.materialGroup),
      ["soaked", "soaked", "arid"]
    );
    assert.deepEqual([...document.materialGroups.ids()], ["soaked"]);
    assert.equal(document.materialGroups.get("soaked")?.roughness, 0.2);
    assert.equal(emissions.length, 2);
  });

  it("rescales every block when the tile size changes", () => {
    const document = new BlocksetDocument({
      tileSize: 16,
      blocks: [makeBlockDef(1, "cube", { defaultTexture: { col: 2, row: 2 } })]
    });
    const emissions = recordEmissions(document);
    assert.equal(document.resizeTiles(32), true);
    assert.equal(document.resizeTiles(32), false);
    assert.equal(document.resizeTiles(0), false);
    assert.equal(document.tileSize, 32);
    assert.deepEqual(document.blocks.get(1)?.defaultTexture, { col: 1, row: 1, size: 16 });
    assert.deepEqual(emissions, ["local tile-size-updated"]);
  });

  it("round-trips through JSON, replacing what it held, then clears", () => {
    const source = new BlocksetDocument({
      tileSize: 8,
      blocks: [makeBlockDef(2, "stair"), makeBlockDef(1, "cube")],
      materialGroups: [{ id: "gold", metalness: 1 }],
      blendGroups: [{ id: "grass", priority: 1, exclude: ["sand"] }]
    });
    const json: BlocksetDocumentJSON = JSON.parse(JSON.stringify(source.toJSON()));
    const document = new BlocksetDocument({ blocks: [makeBlockDef(9, "cube")] });
    let loads = 0;
    document.on("loaded", () => loads++);
    document.load(json);
    assert.deepEqual(document.toJSON(), source.toJSON());
    assert.deepEqual(blockIds(document), [2, 1]);
    assert.equal(loads, 1);
    document.clear();
    assert.deepEqual(
      document.toJSON(),
      { tileSize: 32, blocks: [], materialGroups: [], blendGroups: [] }
    );
    assert.deepEqual(new BlocksetDocument().toJSON(), document.toJSON());
  });

  it("rejects an invalid tile size or block id, leaving itself untouched", () => {
    const document = new BlocksetDocument({ tileSize: 8, blocks: [makeBlockDef(1, "cube")] });
    const [valid, outOfRange] = [2, 0x10000].map((id) => resolveBlockDefinition(makeBlockDef(id, "cube")));
    const before = document.toJSON();
    for (const edit of [
      () => new BlocksetDocument({ tileSize: 0 }),
      () => new BlocksetDocument({ blocks: [makeBlockDef(0, "cube")] }),
      () => document.defineBlock(outOfRange),
      () => document.load({ tileSize: 0, blocks: [], materialGroups: [] }),
      () => document.load({ tileSize: 16, blocks: [valid, outOfRange], materialGroups: [] })
    ]) {
      assert.throws(edit, RangeError);
    }
    assert.deepEqual(document.toJSON(), before);
  });
});
