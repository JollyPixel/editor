// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { HierarchyRows } from "../../src/features/hierarchy/HierarchyRows.ts";
import type { SceneLiveView } from "../../src/editing/SceneEditing.ts";
import { readRows } from "../helpers/hierarchy/hierarchyRows.ts";

type LiveRows = Pick<SceneLiveView, "anchors" | "expandedActors">;

// CONSTANTS
const kNoAnchors: LiveRows = {
  anchors: () => [].values(),
  expandedActors: () => [].values()
};
const kCameraRow = HierarchyRows.componentRowId("camera");
const kBodyRow = HierarchyRows.componentRowId("body");

function litScene() {
  const document = new SceneDocument();
  const lampId = document.addActor({
    name: "Lamp",
    components: [
      { id: "light", type: "Light", data: {}, assets: {} },
      { id: "body", type: "RigidBody", data: {}, assets: {} },
      { id: "camera", type: "Camera", data: {}, assets: {} }
    ]
  });
  assert.ok(lampId !== null);
  const bulbId = document.addActor({
    name: "Bulb",
    parentId: lampId,
    components: [{ id: "mesh", type: "Mesh", data: {}, assets: {} }]
  });
  assert.ok(bulbId !== null);
  const rows = readRows(document.tree, kNoAnchors);

  return { rows, lampId, bulbId };
}

describe("HierarchyRows components", () => {
  test("turns a drop beside a sibling component into a reorder of that actor's components", () => {
    const { rows } = litScene();
    const light = HierarchyRows.componentRowId("light");
    const camera = HierarchyRows.componentRowId("camera");

    assert.deepEqual(
      rows.drop({ movedIds: [light], targetId: camera, where: "below" }),
      { kind: "component", move: { id: "light" } }
    );
    assert.deepEqual(
      rows.drop({ movedIds: [camera], targetId: light, where: "above" }),
      { kind: "component", move: { id: "camera", beforeId: "light" } }
    );
    assert.deepEqual(
      rows.drop({ movedIds: [light], targetId: kBodyRow, where: "below" }),
      { kind: "component", move: { id: "light", beforeId: "camera" } }
    );
  });

  test("moves nothing when a component drops back beside itself", () => {
    const { rows } = litScene();
    const light = HierarchyRows.componentRowId("light");

    assert.strictEqual(rows.drop({ movedIds: [light], targetId: kBodyRow, where: "above" }), null);
    assert.strictEqual(rows.drop({ movedIds: [kBodyRow], targetId: light, where: "below" }), null);
    assert.strictEqual(rows.drop({ movedIds: [kCameraRow], targetId: kBodyRow, where: "below" }), null);
    assert.strictEqual(rows.drop({ movedIds: [light], targetId: light, where: "above" }), null);
  });

  test("refuses a component dropped inside a row, onto another actor's component or onto an actor", () => {
    const { rows, lampId, bulbId } = litScene();
    const light = HierarchyRows.componentRowId("light");
    const mesh = HierarchyRows.componentRowId("mesh");

    assert.strictEqual(rows.accepts({ movedIds: [light], targetId: kCameraRow, where: "inside" }), false);
    assert.strictEqual(rows.accepts({ movedIds: [light], targetId: mesh, where: "above" }), false);
    assert.strictEqual(rows.accepts({ movedIds: [light], targetId: bulbId, where: "inside" }), false);
    assert.strictEqual(rows.accepts({ movedIds: [light, lampId], targetId: lampId, where: "above" }), false);
  });

  test("refuses an actor dropped beside or inside a component row", () => {
    const { rows, bulbId } = litScene();
    const light = HierarchyRows.componentRowId("light");

    for (const where of ["above", "inside", "below"] as const) {
      assert.strictEqual(rows.accepts({ movedIds: [bulbId], targetId: light, where }), false);
    }
  });

  test("lists every row that has children as a branch", () => {
    const { rows, lampId, bulbId } = litScene();

    assert.deepEqual(
      new Set(rows.branchIds()),
      new Set([lampId, bulbId])
    );
  });
});
