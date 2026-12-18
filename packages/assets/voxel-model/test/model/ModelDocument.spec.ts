// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ModelDocument,
  type ModelChange
} from "#src/model/ModelDocument.ts";
import {
  modelChangeLabel,
  removedModelNodes
} from "#src/model/command/modelCommands.ts";
import { BlockTransform } from "#src/model/nodes/BlockTransform.ts";
import { BlockNet } from "#src/model/uv/BlockNet.ts";
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import type { UVLayoutData } from "#src/model/types.ts";

// CONSTANTS
const kUv: UVLayoutData = {
  state: "stacked",
  rect: { x: 0, y: 0, width: 16, height: 16 }
};

function recordChanges(
  document: ModelDocument
): ModelChange[] {
  const changes: ModelChange[] = [];
  document.on("change", (change) => changes.push(change));

  return changes;
}

describe("ModelDocument", () => {
  test("tags local block and folder edits with a local origin", () => {
    const document = new ModelDocument();
    const changes = recordChanges(document);

    const folderId = document.addFolder({ name: "Limbs" });
    const blockId = document.addBlock({ name: "Arm", parentId: folderId });
    assert.ok(blockId !== null);
    document.rename(blockId, "Leg");

    assert.deepEqual(
      changes.map((change) => [change.command.action, change.origin]),
      [
        ["node-added", "local"],
        ["node-added", "local"],
        ["node-renamed", "local"]
      ]
    );
    assert.deepEqual(document.tree.nodes.get(blockId), {
      kind: "block",
      id: blockId,
      parentId: folderId,
      name: "Leg",
      transform: BlockTransform.create(),
      flipAxes: { x: false, y: false, z: false },
      shape: { type: "box" },
      uv: BlockNet.create()
    });
  });

  test("refuses an edit its tree rejects, without a change", () => {
    const document = new ModelDocument();
    const changes = recordChanges(document);

    assert.equal(document.addBlock({ name: "Arm", parentId: "missing" }), null);
    assert.equal(document.rename("missing", "x"), false);
    assert.equal(document.remove("missing"), false);
    assert.deepEqual(changes, []);
  });

  test("applies a remote command once, tagged remote", () => {
    const document = new ModelDocument();
    const changes = recordChanges(document);

    document.applyRemote({
      action: "node-added",
      node: {
        kind: "folder",
        id: "f",
        parentId: null,
        name: "Limbs"
      }
    });

    assert.equal(document.tree.nodes.has("f"), true);
    assert.deepEqual(
      changes.map((change) => change.origin),
      ["remote"]
    );
  });

  test("skips a remote command the local tree rejects", () => {
    const document = new ModelDocument();
    const a = document.addFolder({ id: "a", name: "A" });
    const b = document.addFolder({ id: "b", name: "B" });
    assert.ok(b !== null);
    document.move(b, a);
    const changes = recordChanges(document);

    const applied = document.applyRemote({
      action: "node-moved",
      id: "a",
      parentId: "b",
      transforms: []
    });

    assert.equal(applied, false);
    assert.equal(document.tree.nodes.get("a")?.parentId, null);
    assert.deepEqual(changes, []);
  });

  test("reports every node a removal takes with it, and none for other changes", () => {
    const document = new ModelDocument();
    const folderId = document.addFolder({ name: "Limbs" });
    const blockId = document.addBlock({ name: "Arm", parentId: folderId });
    const changes = recordChanges(document);

    assert.ok(blockId !== null);
    document.rename(blockId, "Leg");
    assert.ok(folderId !== null);
    document.remove(folderId);

    assert.deepEqual(
      changes.map((change) => removedModelNodes(change).map((node) => node.id)),
      [[], [folderId, blockId]]
    );
    assert.equal(document.tree.nodes.size, 0);
  });

  test("names a change after the node or material it touched", () => {
    const document = new ModelDocument();
    const iron = document.addMaterial({ name: "Iron" });
    assert.ok(iron !== null);
    const arm = document.addBlock({ name: "Arm" });
    assert.ok(arm !== null);
    const changes = recordChanges(document);

    document.addBlock({ name: "Leg" });
    document.rename(arm, "Left Arm");
    document.assignMaterial(arm, iron);
    document.changeMaterial(iron, { opacity: 0.5 });
    document.remove(arm);
    document.removeMaterial(iron);

    assert.deepEqual(changes.map(modelChangeLabel), [
      "Add Leg",
      "Rename Arm",
      "Set material of Left Arm",
      "Edit Iron",
      "Delete Left Arm",
      "Delete Iron"
    ]);
  });

  test("loads a snapshot as one reset, with no change events", () => {
    const document = new ModelDocument();
    document.addBlock({ name: "Stale" });
    const changes = recordChanges(document);
    let resets = 0;
    document.on("reset", () => resets++);

    document.load({
      nodes: [
        {
          kind: "folder",
          id: "f",
          parentId: null,
          name: "Limbs"
        }
      ],
      materials: [],
      animationSets: [],
      referenceImage: null
    });

    assert.equal(resets, 1);
    assert.deepEqual(changes, []);
    assert.deepEqual(
      [...document.tree.nodes.values()].map((node) => node.id),
      ["f"]
    );
  });

  test("adds a block with its UV layout in one command", () => {
    const document = new ModelDocument();
    const changes = recordChanges(document);

    const id = document.addBlock({ name: "Arm", uv: kUv });

    assert.equal(changes.length, 1);
    assert.ok(id !== null);
    assert.deepEqual(document.tree.nodes.block(id)?.uv, kUv);
  });

  test("changes the UV layout of a block only", () => {
    const document = new ModelDocument();
    const changes = recordChanges(document);
    const blockId = document.addBlock({ name: "Arm" });
    assert.ok(blockId !== null);
    const folderId = document.addFolder({ name: "Limbs" });
    assert.ok(folderId !== null);

    assert.equal(document.updateUv(blockId, kUv), true);
    assert.equal(document.updateUv(folderId, kUv), false);

    assert.deepEqual(document.tree.nodes.block(blockId)?.uv, kUv);
    assert.deepEqual(
      changes.map((change) => change.command.action),
      ["node-added", "node-added", "node-uv-changed"]
    );
  });

  test("reshapes a block with its UV layout in one command", () => {
    const document = new ModelDocument();
    const blockId = document.addBlock({ name: "Floor", shape: { type: "plane" } });
    assert.ok(blockId !== null);
    const folderId = document.addFolder({ name: "Limbs" });
    assert.ok(folderId !== null);
    const planeUv = BlockNet.create(undefined, { type: "plane" });
    const changes = recordChanges(document);

    assert.deepEqual(document.tree.nodes.block(blockId)?.shape, { type: "plane" });
    assert.deepEqual(document.tree.nodes.block(blockId)?.uv, planeUv);

    assert.equal(document.updateShape(blockId, { type: "box" }, kUv), true);
    assert.equal(document.updateShape(folderId, { type: "plane" }, planeUv), false);

    const block = document.tree.nodes.block(blockId);
    assert.ok(block);
    assert.deepEqual(block.shape, { type: "box" });
    assert.deepEqual(block.uv, kUv);
    assert.deepEqual(changes.map((change) => change.command.action), ["node-shape-changed"]);
  });

  test("adds a material with the default surface and blocks pointing to it", () => {
    const document = new ModelDocument();

    const glass = document.addMaterial({ name: "Glass" });
    assert.ok(glass !== null);
    const plain = document.addBlock({ name: "Plain" });
    assert.ok(plain !== null);
    const window = document.addBlock({ name: "Window", materialId: glass });
    assert.ok(window !== null);

    assert.deepEqual(document.tree.materials.material(glass)?.surface, MaterialSurface.create());
    assert.equal(document.tree.nodes.block(plain)?.materialId, undefined);
    assert.equal(document.tree.nodes.block(window)?.materialId, glass);
    assert.equal(document.addBlock({ name: "Ghost", materialId: "missing" }), null);
  });

  test("keeps a name another material already has, told apart by its id", () => {
    const document = new ModelDocument();
    const first = document.addMaterial({ name: "Glow" });
    assert.ok(first !== null);
    const second = document.addMaterial({
      name: "Glow",
      surface: MaterialSurface.create({ emissive: "#ff0000" })
    });
    assert.ok(second !== null);

    assert.notEqual(first, second);
    assert.deepEqual(
      [...document.tree.materials.values()].map(({ name }) => name),
      ["Glow", "Glow"]
    );
  });

  test("sorts materials into folders, moves them and deletes a folder with its content", () => {
    const document = new ModelDocument();
    const metals = document.addMaterialFolder({ name: "Metals" });
    assert.ok(metals !== null);
    const glass = document.addMaterial({ name: "Glass" });
    assert.ok(glass !== null);
    const steel = document.addMaterial({ name: "Steel", parentId: metals });
    assert.ok(steel !== null);
    const gold = document.addMaterial({ name: "Gold", parentId: metals, beforeId: steel });
    assert.ok(gold !== null);
    const bolt = document.addBlock({ name: "Bolt", materialId: steel });
    assert.ok(bolt !== null);

    assert.equal(document.moveMaterial(glass, null, metals), true);
    assert.equal(document.moveMaterial(metals, metals), false);
    assert.equal(document.addMaterial({ name: "Lost", parentId: glass }), null);
    assert.deepEqual(
      [...document.tree.materials.values()].map(({ name }) => name),
      ["Glass", "Metals", "Gold", "Steel"]
    );

    document.removeMaterial(metals);

    assert.deepEqual([...document.tree.materials.values()].map(({ id }) => id), [glass]);
    assert.equal(document.tree.materials.has(gold), false);
    assert.equal(document.tree.nodes.block(bolt)?.materialId, undefined);
  });
});
