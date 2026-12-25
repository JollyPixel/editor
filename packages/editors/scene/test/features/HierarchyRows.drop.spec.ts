// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { HierarchyRows } from "#src/features/hierarchy/HierarchyRows.ts";
import {
  at,
  component,
  SPAWN
} from "../helpers/levels.ts";
import { readRows } from "../helpers/hierarchy/hierarchyRows.ts";

type Drop = Parameters<HierarchyRows["drop"]>[0];

// CONSTANTS
const kLight = HierarchyRows.componentRowId("light");
const kBody = HierarchyRows.componentRowId("body");
const kCamera = HierarchyRows.componentRowId("camera");
const kMesh = HierarchyRows.componentRowId("mesh");
const kMap = HierarchyRows.componentRowId("map");
const kSpawnRow = HierarchyRows.anchorRowId({ ownerId: "island", anchor: SPAWN });

function drop(
  movedId: string,
  where: Drop["where"],
  targetId: string
): Drop {
  return { movedIds: [movedId], targetId, where };
}

describe("HierarchyRows component drops", () => {
  function litRows(): HierarchyRows {
    const document = new SceneDocument();
    document.addActor({
      id: "lamp",
      name: "Lamp",
      components: [
        component("light", "Light"),
        component("body", "RigidBody"),
        component("camera", "Camera")
      ]
    });
    document.addActor({
      id: "bulb",
      name: "Bulb",
      parentId: "lamp",
      components: [component("mesh", "Mesh")]
    });

    return readRows(document.tree);
  }

  test("turns a drop beside a sibling component into a reorder, and one beside itself into nothing", () => {
    const rows = litRows();

    for (const [detail, move] of [
      [drop(kLight, "below", kCamera), { id: "light" }],
      [drop(kCamera, "above", kLight), { id: "camera", beforeId: "light" }],
      [drop(kLight, "below", kBody), { id: "light", beforeId: "camera" }],
      [drop(kLight, "above", kBody), null],
      [drop(kBody, "below", kLight), null],
      [drop(kCamera, "below", kBody), null],
      [drop(kLight, "above", kLight), null]
    ] as const) {
      assert.deepEqual(
        rows.drop(detail),
        move === null ? null : { kind: "component", move },
        JSON.stringify(detail)
      );
    }
  });

  test("refuses a component anywhere but beside a sibling, and an actor dropped on a component", () => {
    const rows = litRows();

    for (const detail of [
      drop(kLight, "inside", kCamera),
      drop(kLight, "above", kMesh),
      drop(kLight, "inside", "bulb"),
      { ...drop(kLight, "above", "lamp"), movedIds: [kLight, "lamp"] },
      drop("bulb", "above", kLight),
      drop("bulb", "inside", kLight),
      drop("bulb", "below", kLight)
    ]) {
      assert.strictEqual(rows.accepts(detail), false, JSON.stringify(detail));
    }
  });
});

describe("HierarchyRows anchors", () => {
  function anchoredRows(
    keys: string[],
    components = [component("map", "VoxelMap")]
  ): HierarchyRows {
    const document = new SceneDocument();
    document.addActor({ id: "island", name: "Map", components });
    document.addActor({ id: "hero", name: "Hero", parentId: "island", anchor: SPAWN });
    document.addActor({ id: "crate", name: "Crate", parentId: "island" });
    document.addFolder({ id: "props", name: "Props" });
    document.addFolder({ id: "lights", name: "Lights" });

    return readRows(document.tree, {
      live: {
        expandedActors: () => [].values(),
        instanceComponents: () => [].values(),
        anchors: (actorId) => (actorId === "island" ? keys : []).map((key) => {
          const [kind, label] = key.split(":");

          return {
            component: "map",
            anchor: { key, label, kind, pose: { position: at(0), rotation: at(0) } }
          };
        }).values()
      }
    });
  }

  test("lists a component's anchors under its row and nests anchored actors under them", () => {
    const rows = anchoredRows(["layer:ground", SPAWN.key]);

    const [{ children }] = rows.roots;

    assert.deepEqual(children?.map(({ id, label }) => [id, label]), [[kMap, "VoxelMap"], ["crate", "Crate"]]);
    const anchors = children?.[0].children;
    assert.deepEqual(
      anchors?.map(({ label, icon, detail, renamable }) => [label, icon, detail, renamable]),
      [
        ["ground", "actor-anchor", "layer", false],
        ["spawn", "actor-anchor", "object", false]
      ]
    );
    assert.deepEqual(anchors?.[1].children?.map(({ id }) => id), ["hero"]);
    assert.deepEqual([...rows.ancestorIds("hero")], [kSpawnRow, kMap, "island"]);
    assert.deepEqual(rows.row(kSpawnRow), {
      kind: "anchor",
      anchor: { ownerId: "island", anchor: SPAWN },
      inner: false
    });
  });

  test("keeps the actors of a lost anchor under a warning row, even without its component", () => {
    const [{ children: published }] = anchoredRows([]).roots;
    const [{ children: owned }] = anchoredRows([], []).roots;

    for (const missing of [published?.[0].children?.[0], owned?.[0]]) {
      assert.strictEqual(missing?.label, "Missing anchor");
      assert.ok(missing.warning);
      assert.deepEqual(missing.children?.map(({ id }) => id), ["hero"]);
    }
  });

  test("moves an actor onto an anchor and a folder into another, but no folder onto an anchor", () => {
    const rows = anchoredRows([SPAWN.key]);

    for (const [detail, move] of [
      [drop("crate", "inside", kSpawnRow), { id: "crate", parentId: "island", anchor: SPAWN }],
      [drop("lights", "inside", "props"), { id: "lights", parentId: "props" }],
      [drop("props", "inside", kSpawnRow), null],
      [drop(kSpawnRow, "inside", "crate"), null],
      [drop("crate", "above", kSpawnRow), null]
    ] as const) {
      const message = JSON.stringify(detail);
      assert.strictEqual(rows.accepts(detail), move !== null, message);
      assert.deepEqual(rows.drop(detail), move === null ? null : { kind: "actors", moves: [move] }, message);
    }
  });
});
