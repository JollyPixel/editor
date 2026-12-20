// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ActorWrites } from "../../src/editing/ActorWrites.ts";
import { SCENE_HISTORY_SCOPE } from "../../src/features/history/sceneHistory.ts";
import { createActions } from "../helpers/editing/sceneActions.ts";

function lockedFolderScene() {
  const scene = createActions();
  const { document } = scene;
  const folderId = document.addFolder({ name: "Level" });
  assert.ok(folderId !== null);
  const groundId = document.addActor({ name: "Ground", parentId: folderId });
  assert.ok(groundId !== null);
  const crateId = document.addActor({ name: "Crate" });
  assert.ok(crateId !== null);

  return {
    ...scene,
    folderId,
    groundId,
    crateId
  };
}

describe("SceneActions locks", () => {
  test("locks a node and unlocks it, each as an undoable step", () => {
    const { document, history, actions, crateId } = lockedFolderScene();

    assert.equal(actions.lock(crateId, true), true);
    assert.equal(actions.lock(crateId, true), false);
    assert.equal(document.tree.holdsLock(crateId), true);

    history.undo(SCENE_HISTORY_SCOPE);
    assert.equal(document.tree.holdsLock(crateId), false);
  });

  test("leaves a node locked by its parent alone, and every node without the hierarchy capability", () => {
    const { document, access, actions, folderId, groundId, crateId } = lockedFolderScene();
    actions.lock(folderId, true);

    assert.equal(actions.lock(groundId, false), false);
    assert.equal(document.tree.isLocked(groundId), true);

    access.withhold("hierarchy");
    assert.equal(actions.lock(crateId, true), false);
    assert.equal(actions.lock(folderId, false), false);
  });

  test("keeps locked nodes in place when moving several", () => {
    const { document, actions, folderId, groundId, crateId } = lockedFolderScene();
    const shelfId = document.addActor({ name: "Shelf" });
    assert.ok(shelfId !== null);
    actions.lock(folderId, true);

    actions.move([
      { id: groundId, parentId: null },
      { id: folderId, parentId: shelfId },
      { id: crateId, parentId: shelfId }
    ]);

    assert.deepEqual(
      [groundId, folderId, crateId].map((id) => document.tree.node(id)?.parentId),
      [folderId, null, shelfId]
    );
  });

  test("moves unlocked nodes into a locked one", () => {
    const { document, actions, folderId, crateId } = lockedFolderScene();
    actions.lock(folderId, true);

    actions.move([{ id: crateId, parentId: folderId }]);

    assert.equal(document.tree.node(crateId)?.parentId, folderId);
  });
});

describe("ActorWrites.canTransformInViewport", () => {
  test("refuses a locked actor in the viewport while its transform stays writable", () => {
    const { document, access, actions, folderId, groundId, crateId } = lockedFolderScene();
    const writes = new ActorWrites(document, access);
    actions.lock(folderId, true);

    assert.deepEqual(
      [groundId, crateId].map((id) => writes.canTransformInViewport(id)),
      [false, true]
    );
    assert.equal(writes.transform(groundId, { position: { x: 1, y: 0, z: 0 } }), true);

    access.withhold("transforms");
    assert.equal(writes.canTransformInViewport(crateId), false);
  });
});
