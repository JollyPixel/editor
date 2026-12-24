// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { type BlockDefinition, BlockRegistry } from "../../../src/document/blocks/index.ts";
import { FACE } from "../../../src/document/geometry/faceDirection.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { blockDefinedCmd, blockMovedCmd } from "../../helpers/networkCommands.ts";

function makeDef(
  id: number,
  name = `Block${id}`
): BlockDefinition {
  return makeBlockDef(id, "cube", { name });
}

function ids(
  registry: BlockRegistry
): number[] {
  return [...registry].map((block) => block.id);
}

describe("BlockRegistry registration", () => {
  it("refuses the air id wherever a definition enters, leaving the registry untouched", () => {
    const registry = new BlockRegistry([makeDef(1)]);
    const { version, nextId } = registry;
    for (const register of [
      () => new BlockRegistry([makeDef(1), makeDef(0)]),
      () => registry.register(makeDef(0)),
      () => registry.registerMany([makeDef(0)])
    ]) {
      assert.throws(register, /Block id 0 is reserved/);
    }
    assert.deepEqual([registry.version, registry.nextId, registry.size], [version, nextId, 1]);
  });

  it("keeps registration order, the last definition of an id winning in place", () => {
    const registry = new BlockRegistry([makeDef(3), makeDef(1), makeDef(2)]);
    registry.register(makeDef(3, "second"));
    registry.registerMany(new Set([makeDef(3, "third")]));
    assert.deepEqual(ids(registry), [3, 1, 2]);
    assert.equal(registry.get(3)?.name, "third");
    registry.registerMany([makeDef(3, "fourth"), makeDef(4, "new")], { skipExisting: true });
    assert.equal(registry.get(3)?.name, "third");
    assert.equal(registry.get(4)?.name, "new");
  });

  it("fills in the omitted parts of a definition and keeps the explicit ones", () => {
    const bare = { id: 1, name: "A", shapeId: "cube" } as const;
    const explicit = { alphaMode: "blend", collidable: false, cullCoveredFaces: false } as const;
    const resolved = { ...bare, collidable: true, faceTextures: {}, properties: {} };
    assert.deepEqual(new BlockRegistry([bare]).get(1), resolved);
    assert.deepEqual(
      new BlockRegistry([{ ...bare, ...explicit }]).get(1),
      { ...resolved, ...explicit }
    );
    assert.throws(() => new BlockRegistry([{ ...bare, blendGroup: "" }]), RangeError);
  });

  it("resolves every tile against defaultBlocksetId, into a copy", () => {
    const authored: BlockDefinition = {
      id: 5,
      name: "A",
      shapeId: "cube",
      defaultBlocksetId: "terrain",
      defaultTexture: [5, 6],
      faceTextures: {
        [FACE.NegY]: [1, 2],
        [FACE.PosY]: { col: 5, row: 6 }
      }
    };
    const source = structuredClone(authored);
    const block = new BlockRegistry([authored]).get(5);
    assert.deepEqual(block?.defaultTexture, { col: 5, row: 6, blocksetId: "terrain" });
    assert.deepEqual(block?.faceTextures, {
      bottom: { col: 1, row: 2, blocksetId: "terrain" },
      top: { col: 5, row: 6, blocksetId: "terrain" }
    });
    assert.deepEqual(authored, source);
  });

  it("never recycles an id, not across a gap nor after a removal", () => {
    const registry = new BlockRegistry();
    assert.equal(registry.nextId, 1);
    registry.registerMany([makeDef(9), makeDef(2)]);
    assert.equal(registry.nextId, 10);
    registry.moveBlockToIndex(9, 1);
    registry.unregister(9);
    assert.equal(registry.nextId, 10);
  });

  it("removes and clears, bumping the version only for a real change", () => {
    const registry = new BlockRegistry([makeDef(1), makeDef(2), makeDef(3)]);
    assert.equal(registry.version, 3);
    registry.registerMany([makeDef(1)], { skipExisting: true });
    assert.equal(registry.unregister(99), false);
    assert.equal(registry.version, 3);
    assert.equal(registry.unregister(3), true);
    assert.equal(registry.has(3), false);
    assert.equal(registry.get(3), undefined);
    registry.clear();
    assert.deepEqual(ids(registry), []);
    registry.clear();
    assert.equal(registry.version, 5);
  });
});

describe("BlockRegistry properties", () => {
  it("keeps the finite scalars and drops every other value", () => {
    const kept = { hardness: 5, material: "stone", flammable: false };
    const properties = {
      ...kept,
      nested: { deep: true },
      list: [1, 2],
      nothing: null,
      missing: undefined,
      notANumber: NaN,
      endless: Infinity
    } as never;
    assert.deepEqual(new BlockRegistry([makeBlockDef(1, "cube", { properties })]).copyProperties(1), kept);
    const { block } = blockDefinedCmd({ id: 7 });
    const registry = new BlockRegistry();
    registry.applyCommand({ action: "block-defined", block: { ...block, properties } });
    assert.deepEqual(registry.copyProperties(7), kept, "sent by a peer");
  });

  it("ignores a __proto__ key instead of polluting the prototype", () => {
    const registry = new BlockRegistry([
      makeBlockDef(1, "cube", {
        properties: JSON.parse('{ "__proto__": { "polluted": true }, "safe": 1 }')
      })
    ]);
    const properties = registry.copyProperties(1);
    assert.deepEqual(properties, { safe: 1 });
    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(Object.getPrototypeOf(properties), Object.prototype);
  });

  it("copies them in and out", () => {
    const command = blockDefinedCmd({ id: 1 });
    const { properties } = command.block;
    properties.hardness = 5;
    const registry = new BlockRegistry();
    registry.applyCommand(command);
    const copy = registry.copyProperties(1);
    assert.ok(copy);
    copy.hardness = 99;
    properties.hardness = 42;
    assert.deepEqual(registry.copyProperties(1), { hardness: 5 });
    assert.equal(registry.copyProperties(404), undefined);
  });
});

describe("BlockRegistry order", () => {
  it("moves a block to a clamped index, bumping the version only when the order changes", () => {
    const cases: [id: number, toIndex: number, landed: number, order: number[]][] = [
      [1, 2, 2, [2, 3, 1]],
      [3, 0, 0, [3, 1, 2]],
      [1, 99, 2, [2, 3, 1]],
      [3, -5, 0, [3, 1, 2]],
      [1, 0, -1, [1, 2, 3]],
      [404, 0, -1, [1, 2, 3]]
    ];
    for (const [blockId, toIndex, landed, order] of cases) {
      const moved = landed !== -1;
      const registry = new BlockRegistry([makeDef(1), makeDef(2), makeDef(3)]);
      const label = `${blockId} to ${toIndex}`;
      assert.equal(registry.moveBlockToIndex(blockId, toIndex), moved, label);
      assert.deepEqual(ids(registry), order, label);
      assert.equal(registry.version, moved ? 4 : 3, label);

      const peer = new BlockRegistry([makeDef(1), makeDef(2), makeDef(3)]);
      assert.deepEqual(
        peer.applyCommand(blockMovedCmd({ blockId, toIndex })),
        moved ? blockMovedCmd({ blockId, toIndex: landed }) : null,
        label
      );
      assert.deepEqual(ids(peer), order, label);
    }
  });

  it("reports the index of a block", () => {
    const registry = new BlockRegistry([makeDef(5), makeDef(7)]);
    assert.deepEqual([5, 7, 404].map((id) => registry.findIndex(id)), [0, 1, -1]);
  });
});

describe("BlockRegistry.applyCommand", () => {
  it("fills the default blockset into texture references naming none", () => {
    const registry = new BlockRegistry();
    const applied = registry.applyCommand(blockDefinedCmd({ id: 7 }), "stone");
    assert.equal(applied?.action, "block-defined");
    assert.equal(applied.block.defaultTexture?.blocksetId, "stone");
    assert.deepEqual(registry.get(7), applied.block);
  });

  it("removes a block once", () => {
    const registry = new BlockRegistry([makeDef(7)]);
    const command = { action: "block-removed", blockId: 7 } as const;
    assert.deepEqual(registry.applyCommand(command), command);
    assert.equal(registry.applyCommand(command), null);
    assert.equal(registry.has(7), false);
  });
});
