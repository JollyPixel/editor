// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { FOLDER_ICON } from "../../src/features/hierarchy/HierarchyRows.ts";
import { readRows } from "../helpers/hierarchy/hierarchyRows.ts";

// CONSTANTS
const kNoAnchors = {
  anchors: () => [].values(),
  expandedActors: () => [].values()
};

describe("HierarchyRows folders", () => {
  test("nests actors under their folder row and moves a folder dropped into another folder", () => {
    const document = new SceneDocument();
    const folderId = document.addFolder({ name: "Props" });
    assert.ok(folderId !== null);
    const rockId = document.addActor({ name: "Rock", parentId: folderId });
    assert.ok(rockId !== null);
    const otherId = document.addFolder({ name: "Lights" });
    assert.ok(otherId !== null);

    const rows = readRows(document.tree, kNoAnchors);

    const [folder] = rows.roots;
    assert.deepEqual([folder.label, folder.icon, folder.visible], ["Props", FOLDER_ICON, true]);
    assert.deepEqual(folder.children?.map(({ id }) => id), [rockId]);
    assert.deepEqual(rows.drop({ movedIds: [otherId], targetId: folderId, where: "inside" }), {
      kind: "actors",
      moves: [{ id: otherId, parentId: folderId }]
    });
  });
});
