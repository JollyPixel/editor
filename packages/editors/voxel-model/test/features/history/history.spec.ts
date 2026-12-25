// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { BlockNet } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  ANIMATION_LIBRARY,
  type EditorHistoryScope
} from "#src/features/history/index.ts";
import { at } from "../../fixtures/blocks.ts";
import {
  NO_MIRROR,
  createHierarchyFixture
} from "../../fixtures/hierarchy.ts";

// CONSTANTS
const kScopes: readonly EditorHistoryScope[] = ["texture", "material", ANIMATION_LIBRARY];

describe("editor history", () => {
  test("undoes each edit of several commands in one step", () => {
    const { addBlock, document, history, hierarchy, create, read } = createHierarchyFixture();
    const body = addBlock({ name: "Body" }).uuid;
    addBlock({ name: "Arm", parentId: body });
    const spire = create("Spire");
    const edits: [label: string, edit: () => void][] = [
      ["Duplicate Body", () => hierarchy.duplicate(body, {
        name: "Body Copy",
        includeChildren: true,
        mirrorAxes: { ...NO_MIRROR, x: true }
      })],
      ["Set shape of Spire", () => hierarchy.reshape(spire, { type: "cone", sides: 8 })],
      ["Transform Spire", () => hierarchy.transform(spire, {
        ...read(spire).transform,
        size: { x: 2, y: 1, z: 1 }
      })],
      ["Delete Body", () => hierarchy.remove(body, { withChildren: false })]
    ];

    for (const [label, edit] of edits) {
      const before = [...document.tree.nodes.values()];
      const { undoCount } = history.state("texture");
      edit();

      assert.notDeepEqual([...document.tree.nodes.values()], before, label);
      assert.partialDeepStrictEqual(history.state("texture"), {
        undoLabel: label,
        undoCount: undoCount + 1
      });
      assert.equal(history.undo("texture"), true, label);
      assert.deepEqual([...document.tree.nodes.values()], before, label);
    }
  });

  test("tree edits and transforms share Build, materials keep their own, and UV edits have none", () => {
    const { addBlock, document, history, hierarchy, read } = createHierarchyFixture();
    const { uuid } = addBlock({ name: "Body" });
    const uv = BlockNet.create({ x: 32, y: 0 });
    hierarchy.rename(uuid, "Torso");
    const metal = document.addMaterial({ name: "Metal" });
    assert.ok(metal !== null);
    document.transform(uuid, at(4));
    const steps = kScopes.map((scope) => history.state(scope).undoCount);

    document.updateUv(uuid, uv);
    assert.deepEqual(kScopes.map((scope) => history.state(scope).undoCount), steps);

    assert.equal(history.state("texture").undoLabel, "Transform Torso");
    history.undo("texture");
    history.undo("texture");
    assert.equal(read(uuid).name, "Body");
    assert.deepEqual([read(uuid).transform, read(uuid).uv], [at(0), uv]);

    assert.ok(document.tree.materials.get(metal));
    assert.equal(history.state("material").undoLabel, "Add material Metal");
    history.undo("material");
    assert.equal(document.tree.materials.get(metal), undefined);
  });
});
