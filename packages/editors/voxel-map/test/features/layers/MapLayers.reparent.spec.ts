// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { JollyReparentDetail } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { MapLayers } from "../../../src/features/layers/MapLayers.ts";
import {
  ObjectRef,
  type LayerRef
} from "../../../src/state/index.ts";
import {
  DOOR,
  layerNames,
  objectsIn,
  setupLayers,
  SPAWNS,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";

// CONSTANTS
const kA = voxelRef("A");
const kC = voxelRef("C");
const kSpawnPoint = new ObjectRef("Spawns", "spawn");
const kAnywhere = ["above", "inside", "below"] as const;

function drop(
  moved: LayerRef,
  target: LayerRef,
  where: JollyReparentDetail["where"]
): JollyReparentDetail {
  return {
    movedIds: [moved.key],
    targetId: target.key,
    where
  };
}

describe("MapLayers.acceptsDrop", () => {
  test("accepts only a voxel layer beside another and an object inside another layer", () => {
    const accepted: [LayerRef, LayerRef, readonly string[]][] = [
      [kC, kA, ["above", "below"]],
      [kC, TRIGGERS, []],
      [kC, DOOR, []],
      [DOOR, SPAWNS, ["inside"]],
      [DOOR, TRIGGERS, []],
      [DOOR, kSpawnPoint, []],
      [TRIGGERS, kA, []],
      [TRIGGERS, SPAWNS, []],
      [TRIGGERS, kSpawnPoint, []]
    ];

    for (const [moved, target, places] of accepted) {
      assert.deepEqual(
        kAnywhere.filter((where) => MapLayers.acceptsDrop(drop(moved, target, where))),
        places,
        `${moved.key} on ${target.key}`
      );
    }
  });

  test("refuses the whole drop when one moved row is not allowed", () => {
    assert.equal(
      MapLayers.acceptsDrop({
        ...drop(kC, kA, "above"),
        movedIds: [kC.key, TRIGGERS.key]
      }),
      false
    );
  });
});

describe("MapLayers.reparent", () => {
  test("lands a layer where the drop marker showed it", () => {
    const cases = [
      ["D", "B", "above", "CDBA"],
      ["D", "B", "below", "CBDA"],
      ["A", "C", "above", "DACB"],
      ["A", "C", "below", "DCAB"],
      ["C", "B", "above", "DCBA"],
      ["C", "D", "below", "DCBA"],
      ["A", "D", "above", "ADCB"],
      ["D", "A", "below", "CBAD"],
      ["D", "A", "inside", "DCBA"],
      ["A", "NoSuch", "above", "DCBA"],
      ["NoSuch", "A", "above", "DCBA"]
    ] as const;

    for (const [moved, target, where, expected] of cases) {
      const { world, layers } = setupLayers();
      world.addLayer("D");

      layers.reparent(drop(voxelRef(moved), voxelRef(target), where));

      assert.equal(layerNames(world).join(""), expected, `${moved} ${where} ${target}`);
    }
  });

  test("emits one layer-moved command for the whole move", () => {
    const { world, layers } = setupLayers();
    const actions: string[] = [];
    world.on("command", (event) => actions.push(event.action));

    layers.reparent(drop(kC, kA, "below"));

    assert.deepEqual(actions, ["layer-moved"]);
  });

  test("hands an existing object to the object layer it is dropped inside", () => {
    const { world, layers } = setupLayers();

    layers.reparent(drop(new ObjectRef("Triggers", "gone"), SPAWNS, "inside"));
    assert.equal(objectsIn(world, "Triggers").length, 1);
    assert.deepEqual(objectsIn(world, "Spawns"), []);

    layers.reparent(drop(DOOR, SPAWNS, "inside"));
    assert.deepEqual(objectsIn(world, "Triggers"), []);
    assert.equal(objectsIn(world, "Spawns")[0].id, "door");
  });
});
