// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { LayerVisibilityStore } from "../../../src/features/layers/LayerVisibilityStore.ts";
import { ObjectRef } from "../../../src/state/index.ts";
import {
  DOOR,
  SPAWNS,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";

// CONSTANTS
const kGround = voxelRef("Ground");
const kDeco = voxelRef("Deco");
const kTrap = new ObjectRef("Triggers", "trap");
const kSpawn = new ObjectRef("Spawns", "spawn");
const kEntries = [kGround, kDeco, TRIGGERS, DOOR, kTrap, SPAWNS, kSpawn];

function overrides(
  store: LayerVisibilityStore
): (boolean | undefined)[] {
  return kEntries.map(({ key }) => store.visibilityOverride(key));
}

describe("LayerVisibilityStore", () => {
  test("prefers an override over the saved value until forgotten, announcing each change once", () => {
    const store = new LayerVisibilityStore();
    const changes: boolean[] = [];
    store.subscribe("change", (key) => {
      assert.equal(key, kGround.key);
      changes.push(store.resolve(key, true));
    });
    assert.equal(store.resolve(kGround.key, true), true);
    assert.equal(store.resolve(kGround.key, false), false);

    store.override(kGround.key, true);
    store.override(kGround.key, false);
    store.override(kGround.key, false);
    store.forget(kGround.key);
    store.forget(kGround.key);

    assert.deepEqual(changes, [true, false, true]);
  });

  test("shows only a layer and leaves the objects of other layers alone", () => {
    const store = new LayerVisibilityStore();
    store.override(kDeco.key, true);

    store.showOnly(TRIGGERS, kEntries);

    assert.deepEqual(
      overrides(store),
      [false, false, true, undefined, undefined, false, undefined]
    );
  });

  test("shows only an object, its layer, and hides its siblings, then every entry again", () => {
    const store = new LayerVisibilityStore();

    store.showOnly(DOOR, kEntries);
    assert.deepEqual(overrides(store), [false, false, true, true, false, false, undefined]);

    store.showAll(kEntries);
    assert.deepEqual(new Set(overrides(store)), new Set([true]));
  });
});
