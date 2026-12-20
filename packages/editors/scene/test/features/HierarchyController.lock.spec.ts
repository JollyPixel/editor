// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ContextMenuEntry,
  JollyToggleLockDetail
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { createHierarchy } from "../helpers/hierarchy/hierarchyController.ts";

// CONSTANTS
const kPoint = { x: 0, y: 0 };

function lockItem(
  items: readonly ContextMenuEntry[]
) {
  const item = items.find(
    (entry) => entry !== "separator" && (entry.id === "lock" || entry.id === "unlock")
  );
  assert.ok(item !== undefined && item !== "separator");

  return item;
}

function levelHierarchy() {
  const scene = createHierarchy();
  const { document } = scene;
  const folderId = document.addFolder({ name: "Level" });
  assert.ok(folderId !== null);
  const groundId = document.addActor({ name: "Ground", parentId: folderId });
  assert.ok(groundId !== null);

  return {
    ...scene,
    folderId,
    groundId
  };
}

describe("HierarchyController locks", () => {
  test("locks a row from its toggle and marks the rows under it as locked by it", () => {
    const { document, hierarchy, mapId, folderId, groundId } = levelHierarchy();

    hierarchy.handleToggleLock(new CustomEvent<JollyToggleLockDetail>("jolly-toggle-lock", {
      detail: { id: folderId, locked: true }
    }));

    assert.equal(document.tree.holdsLock(folderId), true);
    const [map, folder] = hierarchy.nodes;
    assert.deepEqual(
      [map.id, map.locked, folder.locked, folder.children?.map(({ locked }) => locked)],
      [mapId, false, true, ["inherited"]]
    );
    assert.equal(document.tree.holdsLock(groundId), false);
  });

  test("refuses to drag a locked row and still takes a drop into it", () => {
    const { editing, hierarchy, mapId, folderId, groundId } = levelHierarchy();
    editing.actions.lock(folderId, true);

    assert.deepEqual(
      [
        hierarchy.acceptDrop({ movedIds: [folderId], targetId: mapId, where: "inside" }),
        hierarchy.acceptDrop({ movedIds: [groundId], targetId: mapId, where: "inside" }),
        hierarchy.acceptDrop({ movedIds: [mapId, groundId], targetId: folderId, where: "above" }),
        hierarchy.acceptDrop({ movedIds: [mapId], targetId: folderId, where: "inside" })
      ],
      [false, false, false, true]
    );
  });

  test("offers Lock, then Unlock on the row that holds the lock only", async() => {
    const { document, hierarchy, folderId, groundId } = levelHierarchy();

    const lock = lockItem(hierarchy.openMenu(folderId).items);
    assert.deepEqual([lock.id, lock.disabled], ["lock", false]);
    await hierarchy.openMenu(folderId).run("lock", kPoint);
    assert.equal(document.tree.holdsLock(folderId), true);

    const inherited = lockItem(hierarchy.openMenu(groundId).items);
    assert.deepEqual([inherited.id, inherited.disabled], ["lock", true]);

    const unlock = lockItem(hierarchy.openMenu(folderId).items);
    assert.deepEqual([unlock.id, unlock.disabled], ["unlock", false]);
    await hierarchy.openMenu(folderId).run("unlock", kPoint);
    assert.equal(document.tree.isLocked(groundId), false);
  });

  test("disables Lock without the hierarchy capability", () => {
    const { access, hierarchy, folderId } = levelHierarchy();

    access.withhold("hierarchy");

    assert.equal(lockItem(hierarchy.openMenu(folderId).items).disabled, true);
  });
});
