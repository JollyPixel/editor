// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneGameExport } from "#src/index.ts";
import { sceneCommandSpec } from "#src/model/command/sceneCommands.ts";
import {
  actor,
  folder,
  loadedTree
} from "../../helpers/scene.ts";

describe("SceneTree locks", () => {
  test("locks a node and unlocks it, leaving no flag behind", () => {
    const tree = loadedTree([folder("F"), actor("A")]);

    tree.apply({ action: "node-lock-changed", id: "F", locked: true });
    tree.apply({ action: "node-lock-changed", id: "A", locked: true });
    assert.deepEqual([tree.folder("F")?.locked, tree.actor("A")?.locked], [true, true]);

    tree.apply({ action: "node-lock-changed", id: "A", locked: false });
    assert.equal("locked" in (tree.actor("A") ?? {}), false);
    assert.equal(tree.isLocked("A"), false);
  });

  test("locks everything under a locked node, the actors of an instance included", () => {
    const tree = loadedTree([
      folder("F"),
      actor("A", { parentId: "F" }),
      actor("B", { parentId: "A", prefab: { id: "house", kind: "scene" } }),
      actor("C")
    ]);

    tree.apply({ action: "node-lock-changed", id: "F", locked: true });

    assert.deepEqual(
      ["F", "A", "B", "B/door", "C", "C/door", "missing"].map((id) => tree.isLocked(id)),
      [true, true, true, true, false, false, false]
    );
    assert.deepEqual(
      ["F", "A"].map((id) => tree.holdsLock(id)),
      [true, false]
    );
  });

  test("inverts to the lock the node held before", () => {
    const tree = loadedTree([actor("A", { locked: true })]);
    const command = {
      action: "node-lock-changed",
      id: "A",
      locked: false
    } as const;

    const [inverse] = sceneCommandSpec(command).invert(tree, command);
    tree.apply(command);
    tree.apply(inverse);

    assert.equal(tree.holdsLock("A"), true);
  });

  test("refuses a node that does not exist", () => {
    const tree = loadedTree([actor("A")]);

    assert.equal(
      tree.accepts({ action: "node-lock-changed", id: "missing", locked: true }),
      false
    );
  });

  test("leaves the lock out of the game file", () => {
    const tree = loadedTree([actor("A", { locked: true })]);

    assert.equal("locked" in (new SceneGameExport(tree).actor("A") ?? {}), false);
  });
});
