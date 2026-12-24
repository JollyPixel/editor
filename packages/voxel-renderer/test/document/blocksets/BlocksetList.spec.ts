// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MISSING_BLOCKSET_ID,
  BlocksetList,
  type BlocksetDefinition
} from "../../../src/document/blocksets/index.ts";
import { MAX_BLOCKSET_SLOT } from "../../../src/document/blocks/index.ts";

// CONSTANTS
const kAsset = { id: "a1", kind: "blockset" };

function readSlots(
  list: BlocksetList
): [string, number | undefined][] {
  return Array.from(list, ({ id, slot }) => [id, slot]);
}

describe("BlocksetList", () => {
  it("keeps declaration order, the first id as default", () => {
    const list = new BlocksetList([
      { id: "", src: "empty", tileSize: 16 },
      { id: "zero", src: "zero", tileSize: 0 },
      { id: "b", src: "b", tileSize: 16 },
      { id: "a", src: "a", tileSize: 32 },
      { id: "b", src: "dup", tileSize: 8 }
    ]);
    assert.deepEqual(Array.from(list, (def) => def.src), ["b", "a"]);
    assert.equal(list.defaultBlocksetId, "b");
    assert.equal(new BlocksetList().defaultBlocksetId, null);
  });

  it("copies the definitions it takes and returns", () => {
    const asset = { ...kAsset };
    const list = new BlocksetList([{ id: "a", asset, tileSize: 16 }]);
    asset.id = "mutated";
    for (const definition of [list.definitions()[0], list.get("a"), list.findBySlot(0)]) {
      assert.deepEqual(definition, { id: "a", asset: kAsset, tileSize: 16, slot: 0 });
      definition.tileSize = 99;
      assert.ok(definition.asset);
      definition.asset.id = "mutated";
    }
    assert.deepEqual(list.get("a")?.asset, kAsset);
    assert.equal(list.get("a")?.tileSize, 16);
  });

  it("refuses an undeclarable definition, a duplicate or a taken slot", () => {
    const list = new BlocksetList([{ id: "a", asset: kAsset, slot: 1 }]);
    const { version } = list;
    const refused: BlocksetDefinition[] = [
      { id: "", asset: kAsset },
      { id: "a", asset: kAsset },
      { id: MISSING_BLOCKSET_ID, asset: kAsset },
      { id: "size", src: "x", tileSize: 0 },
      { id: "url", src: "url.png" },
      { id: "slot", asset: kAsset, slot: 1 },
      { id: "slot", asset: kAsset, slot: -1 },
      { id: "slot", asset: kAsset, slot: MAX_BLOCKSET_SLOT + 1 },
      { id: "slot", asset: kAsset, slot: 1.5 }
    ];
    for (const definition of refused) {
      assert.equal(list.add(definition), false, JSON.stringify(definition));
    }
    assert.deepEqual([list.size, list.version], [1, version]);
  });

  it("gives each blockset the lowest slot neither taken nor reserved", () => {
    const list = new BlocksetList([
      { id: "a", asset: kAsset },
      { id: "b", src: "b", tileSize: 16, slot: 0 },
      { id: "c", asset: kAsset, slot: 3 },
      { id: "d", asset: kAsset }
    ]);
    assert.deepEqual(readSlots(list), [["a", 1], ["b", 0], ["c", 3], ["d", 2]]);
    assert.equal(list.findAvailableSlot(), 4);
    assert.equal(list.findAvailableSlot([4, 5]), 6);
    assert.equal(list.findBySlot(3)?.id, "c");
    assert.equal(list.findBySlot(4), undefined);
    list.remove("b");
    list.add({ id: "e", asset: kAsset });
    assert.equal(list.get("e")?.slot, 0);
  });

  it("has no slot left once every one is taken", () => {
    const list = new BlocksetList(Array.from(
      { length: MAX_BLOCKSET_SLOT + 1 },
      (_, index) => {
        return { id: `b${index}`, asset: kAsset };
      }
    ));
    assert.equal(list.size, MAX_BLOCKSET_SLOT + 1);
    assert.equal(list.findAvailableSlot(), null);
    assert.equal(list.add({ id: "extra", asset: kAsset }), false);
  });

  it("declares over an existing blockset while keeping its slot", () => {
    const list = new BlocksetList();
    assert.equal(list.declare({ id: "a", asset: kAsset, slot: 4 }), true);
    assert.equal(list.declare({ id: "a", asset: kAsset, tileSize: 32, slot: 7 }), true);
    assert.equal(list.declare({ id: "a", src: "a", tileSize: 0 }), false);
    assert.deepEqual(list.get("a"), { id: "a", asset: kAsset, tileSize: 32, slot: 4 });
  });

  it("bumps its version on every change", () => {
    const list = new BlocksetList();
    const before = list.version;
    list.add({ id: "a", asset: kAsset });
    list.declare({ id: "a", asset: kAsset, tileSize: 8 });
    assert.equal(list.remove("a"), true);
    assert.equal(list.remove("a"), false);
    assert.equal(list.version, before + 3);
  });
});
