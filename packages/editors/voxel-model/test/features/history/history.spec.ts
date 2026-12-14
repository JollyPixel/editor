// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { BlockUvLayouts } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  ANIMATION_LIBRARY,
  createEditorHistory,
  type EditorHistoryScope
} from "#src/features/history/index.ts";
import { ModelHierarchy } from "#src/model/index.ts";
import {
  NO_LOCKS,
  recordHierarchyEdits,
  createModelFixture
} from "../../fixtures/model.ts";
import { modelAccess } from "../../fixtures/modelAccess.ts";

// CONSTANTS
const kNoMirror = { x: false, y: false, z: false };
const kScopes: readonly EditorHistoryScope[] = ["texture", "material", ANIMATION_LIBRARY];

describe("ModelHierarchy undo steps", () => {
  function createHarness() {
    const fixture = createModelFixture();
    const history = createEditorHistory({ document: fixture.document });
    const hierarchy = new ModelHierarchy({
      document: fixture.document,
      edits: recordHierarchyEdits(history),
      textureSize: () => {
        return { x: 256, y: 256 };
      },
      poses: fixture.blocks,
      access: modelAccess(),
      locks: NO_LOCKS
    });

    return { ...fixture, history, hierarchy };
  }

  test("undoes a mirrored duplicate with children in one step", () => {
    const { addBlock, document, history, hierarchy } = createHarness();
    const body = addBlock({ name: "Body" });
    addBlock({ name: "Arm", parentId: body.uuid });
    const before = [...document.tree.nodes.values()];

    hierarchy.duplicate(body.uuid, {
      name: "Body Copy",
      includeChildren: true,
      mirrorAxes: { ...kNoMirror, x: true }
    });

    assert.equal(history.state("texture").undoLabel, "Duplicate Body");
    assert.equal(history.undo("texture"), true);
    assert.deepEqual([...document.tree.nodes.values()], before);
    assert.equal(history.state("texture").canUndo, true);
  });

  test("undoes a reshape that carried the pivot along in one step", () => {
    const { document, history, hierarchy } = createHarness();
    const uuid = hierarchy.createBlock("Spire", null);
    assert.ok(uuid);
    const before = document.tree.nodes.block(uuid);

    hierarchy.reshape(uuid, { type: "cone", sides: 8 });

    assert.equal(history.state("texture").undoLabel, "Set shape of Spire");
    assert.equal(history.undo("texture"), true);
    assert.deepEqual(document.tree.nodes.block(uuid), before);
  });

  test("undoes a resize and the UV net that followed it in one step", () => {
    const { document, history, hierarchy } = createHarness();
    const uuid = hierarchy.createBlock("Crate", null);
    assert.ok(uuid);
    const before = document.tree.nodes.block(uuid);
    assert.ok(before);

    hierarchy.transform(uuid, { ...before.transform, size: { x: 2, y: 1, z: 1 } });

    assert.notDeepEqual(document.tree.nodes.block(uuid)?.uv, before.uv);
    assert.equal(history.state("texture").undoCount, 2);
    assert.equal(history.undo("texture"), true);
    assert.deepEqual(document.tree.nodes.block(uuid), before);
  });

  test("undoes a delete that kept its children in one step", () => {
    const { addBlock, document, history, hierarchy } = createHarness();
    const body = addBlock({ name: "Body" });
    const arm = addBlock({ name: "Arm", parentId: body.uuid });

    hierarchy.remove(body.uuid, { withChildren: false });

    assert.equal(history.state("texture").undoLabel, "Delete Body");
    assert.equal(history.undo("texture"), true);
    assert.equal(document.tree.nodes.get(arm.uuid)?.parentId, body.uuid);
    assert.equal(document.tree.nodes.listChildren(null).length, 1);
  });

  test("tree edits and transforms share Build, materials keep their own", () => {
    const { addBlock, document, history, hierarchy } = createHarness();
    const body = addBlock({ name: "Body" });
    const block = document.tree.nodes.block(body.uuid);
    assert.ok(block);
    const rest = block.transform;

    hierarchy.rename(body.uuid, "Torso");
    const metal = document.addMaterial({ name: "Metal" });
    assert.ok(metal !== null);
    document.transform(body.uuid, { ...rest, position: { x: 4, y: 0, z: 0 } });

    assert.equal(history.state("texture").undoLabel, "Transform Torso");
    assert.equal(history.undo("texture"), true);
    assert.equal(history.undo("texture"), true);
    assert.equal(document.tree.nodes.get(body.uuid)?.name, "Body");
    assert.notEqual(document.tree.materials.get(metal), undefined);

    assert.equal(history.state("material").undoLabel, "Add material Metal");
    assert.equal(history.undo("material"), true);
    assert.equal(document.tree.materials.get(metal), undefined);
  });

  test("a UV edit is in no history, and leaves the Build step before it undoable", () => {
    const { addBlock, document, history } = createHarness();
    const body = addBlock({ name: "Body" });
    const block = document.tree.nodes.block(body.uuid);
    assert.ok(block);
    const rest = block.transform;
    document.transform(body.uuid, { ...rest, position: { x: 4, y: 0, z: 0 } });
    const steps = kScopes.map((scope) => history.state(scope).undoCount);

    const uv = BlockUvLayouts.net({ x: 32, y: 0 });
    document.updateUv(body.uuid, uv);

    assert.deepEqual(kScopes.map((scope) => history.state(scope).undoCount), steps);
    assert.equal(history.undo("texture"), true);
    assert.equal(document.tree.nodes.block(body.uuid)?.transform.position.x, rest.position.x);
    assert.deepEqual(document.tree.nodes.block(body.uuid)?.uv, uv);
  });
});
