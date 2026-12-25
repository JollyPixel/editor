// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  assertClose,
  at,
  mapLevel,
  SPAWN
} from "../helpers/levels.ts";
import {
  actorNames,
  createSceneEditing
} from "../helpers/sceneEditing.ts";

describe("SceneActions", () => {
  test("duplicates selected subtrees once each, after their source, as one step", () => {
    const { document, selection, actions } = createSceneEditing();
    document.addActor({ id: "parent", name: "Parent" });
    document.addActor({ id: "child", name: "Child", parentId: "parent" });
    document.addActor({ name: "Last" });
    selection.select(["child", "parent"]);

    const copies = actions.duplicateSelection();

    assert.deepEqual(actorNames(document), ["Parent", "Child", "Parent (1)", "Child", "Last"]);
    assert.strictEqual(copies.length, 1);
    assert.deepEqual(selection.ids, copies);

    actions.undo();
    assert.deepEqual(actorNames(document), ["Parent", "Child", "Last"]);
  });

  test("deletes the selected roots as one step and drops them from the selection", () => {
    const { document, selection, actions } = createSceneEditing();
    document.addActor({ id: "first", name: "First" });
    document.addActor({ id: "second", name: "Second" });
    selection.select(["first", "second"]);

    actions.removeSelection();

    assert.deepEqual(actorNames(document), []);
    assert.deepEqual(selection.ids, []);
    actions.undo();
    assert.deepEqual(actorNames(document), ["First", "Second"]);
  });

  test("moves an actor or a folder of actors to a new parent keeping world poses, as one step", () => {
    const { document, actions } = createSceneEditing();
    const { tree } = document;
    document.addActor({
      id: "parent",
      name: "Parent",
      transform: { position: at(10), rotation: at(0, 90) }
    });
    document.addFolder({ id: "props", name: "Props", parentId: "parent" });
    for (const [id, parentId] of [["child", "parent"], ["rock", "props"]]) {
      document.addActor({ id, name: id, parentId, transform: { position: at(1) } });
    }

    actions.move([{ id: "child", parentId: null }, { id: "props", parentId: null }]);

    assert.deepEqual(["child", "props"].map((id) => tree.node(id)?.parentId), [null, null]);
    for (const id of ["child", "rock"]) {
      const actor = tree.actor(id);
      assert.ok(actor);
      assertClose(actor.transform.position, at(10, 0, -1));
      assertClose(actor.transform.rotation, at(0, 90));
    }

    actions.undo();
    for (const [id, moved] of [["child", "child"], ["props", "rock"]]) {
      assert.strictEqual(tree.node(id)?.parentId, "parent");
      assert.deepEqual(tree.actor(moved)?.transform.position, at(1));
    }
  });

  test("moves an actor onto an anchor keeping its world pose", () => {
    const { document, actions } = createSceneEditing(mapLevel());
    document.transform("island", { position: at(10) });
    document.addActor({ id: "hero", name: "Hero", transform: { position: at(15, 0, -2) } });

    actions.move([{ id: "hero", parentId: "island", anchor: SPAWN }]);

    const hero = document.tree.actor("hero");
    assert.ok(hero);
    assert.deepEqual([hero.parentId, hero.anchor], ["island", SPAWN]);
    assertClose(hero.transform.position, at(2));
    assertClose(hero.transform.rotation, at(0, -90));
  });

  test("adds and selects an empty actor, a folder and an instance of the picked scene", async() => {
    const house = { id: "house", kind: "scene" };
    const { document: { tree }, selection, actions } = createSceneEditing(undefined, { picked: house });
    const folderId = actions.addFolder("gone");
    assert.ok(folderId !== null);
    assert.deepEqual(selection.ids, [folderId]);
    assert.deepEqual([tree.folder(folderId)?.name, tree.folder(folderId)?.parentId], ["Folder", null]);

    const actorId = actions.addActor(folderId);
    assert.ok(actorId !== null);
    assert.deepEqual(selection.ids, [actorId]);
    const actor = tree.actor(actorId);
    assert.deepEqual([actor?.name, actor?.parentId, actor?.components], ["Actor", folderId, []]);

    const instanceId = await actions.addInstance(null);
    assert.ok(instanceId !== null);
    assert.deepEqual(selection.ids, [instanceId]);
    const instance = tree.actor(instanceId);
    assert.deepEqual([instance?.name, instance?.prefab, instance?.components], ["Overworld", house, []]);
  });
});

describe("SceneActions locks", () => {
  function lockedLevel() {
    const scene = createSceneEditing();
    const { document, actions } = scene;
    document.addFolder({ id: "level", name: "Level" });
    document.addActor({ id: "ground", name: "Ground", parentId: "level" });
    document.addActor({ id: "crate", name: "Crate" });
    actions.lock("level", true);

    return scene;
  }

  test("locks a node once, as an undoable step, and leaves one locked by its parent alone", () => {
    const { document: { tree }, actions } = lockedLevel();

    assert.equal(actions.lock("level", true), false);
    assert.equal(actions.lock("ground", false), false);
    assert.deepEqual([tree.holdsLock("level"), tree.isLocked("ground")], [true, true]);

    actions.undo();
    assert.equal(tree.holdsLock("level"), false);
  });

  test("keeps locked nodes in place when moving several, but moves others into a locked one", () => {
    const { document, actions } = lockedLevel();
    document.addActor({ id: "shelf", name: "Shelf" });

    actions.move([
      { id: "ground", parentId: null },
      { id: "level", parentId: "shelf" },
      { id: "crate", parentId: "level" }
    ]);

    assert.deepEqual(
      ["ground", "level", "crate"].map((id) => document.tree.node(id)?.parentId),
      ["level", null, "level"]
    );
  });
});
