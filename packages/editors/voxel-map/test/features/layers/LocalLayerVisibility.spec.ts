// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelLayerVisibility } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { LocalLayerVisibility } from "../../../src/features/layers/LocalLayerVisibility.ts";
import { LayerVisibilityStore } from "../../../src/features/layers/LayerVisibilityStore.ts";
import { ObjectRef } from "../../../src/state/index.ts";
import { createEditorMap } from "../../helpers/editorMap.ts";
import {
  createLayeredWorld,
  DOOR,
  SPAWNS,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";

// CONSTANTS
const kA = voxelRef("A").key;

function setup(
  visibility = new LayerVisibilityStore()
) {
  const world = createLayeredWorld();
  const editorMap = createEditorMap(world);
  const layers = new VoxelLayerVisibility();

  return {
    world,
    layers,
    editorMap,
    visibility,
    local: new LocalLayerVisibility({
      world,
      layers,
      editorMap,
      visibility
    }),
    shown: () => world.layers()
      .filter((layer) => layers.isVisible(layer))
      .map((layer) => layer.name)
      .reverse()
      .join("")
  };
}

describe("LocalLayerVisibility", () => {
  test("hides an entry in the view only, without a command, until forgotten", () => {
    const { world, layers, visibility, shown } = setup();
    const actions: string[] = [];
    world.on("command", (command) => actions.push(command.action));

    visibility.override(kA, false);
    visibility.override(TRIGGERS.key, false);
    assert.equal(shown(), "BC");
    assert.equal(world.findLayer("A")?.visible, true);
    assert.equal(world.objectLayers.get("Triggers")?.visible, true);
    assert.deepEqual(actions, []);

    visibility.forget(kA);
    assert.equal(shown(), "ABC");
    assert.equal(layers.overrides.size, 0);
  });

  test("keeps the local value over an incoming visibility update", () => {
    const { world, visibility, shown } = setup();
    visibility.override(kA, true);

    world.updateLayer("A", { visible: false });

    assert.equal(shown(), "ABC");
  });

  test("gives a cloned layer the override of its source, if any", () => {
    const { world, visibility } = setup();
    visibility.override(kA, false);

    const clone = world.cloneLayer("A");
    world.cloneLayer("B");

    assert.deepEqual([...visibility.keys], [kA, `voxel:${clone?.name}`]);
    assert.equal(visibility.resolve(`voxel:${clone?.name}`, true), false);
  });

  test("forgets the overrides of removed entries and follows a moved object", () => {
    const { world, visibility } = setup();
    const moved = new ObjectRef("Spawns", "door");
    for (const ref of [voxelRef("B"), voxelRef("C"), DOOR, SPAWNS]) {
      visibility.override(ref.key, false);
    }

    world.removeLayer("B");
    world.mergeLayer("C", "A");
    assert.deepEqual([...visibility.keys], [DOOR.key, SPAWNS.key]);

    world.objectLayers.moveObject("Triggers", "door", "Spawns");
    assert.deepEqual([...visibility.keys], [SPAWNS.key, moved.key]);
    assert.equal(visibility.resolve(moved.key, true), false);

    world.objectLayers.removeObject("Spawns", "door");
    assert.deepEqual([...visibility.keys], [SPAWNS.key]);
  });

  test("forgets an object layer with its objects when it is removed", () => {
    const { world, visibility } = setup();
    for (const ref of [TRIGGERS, DOOR, SPAWNS]) {
      visibility.override(ref.key, false);
    }

    world.objectLayers.remove("Triggers");

    assert.deepEqual([...visibility.keys], [SPAWNS.key]);
  });

  test("conceals a layer over its override and across a reset, until released", () => {
    const { layers, editorMap, visibility, local, shown } = setup();

    const release = local.conceal("A");
    visibility.override(kA, true);
    assert.equal(shown(), "BC");
    editorMap.emit("reset");
    assert.equal(shown(), "BC");

    visibility.forget(kA);
    release();
    assert.equal(shown(), "ABC");
    assert.equal(layers.overrides.size, 0);
  });

  test("isolates one layer, hides layers added meanwhile, then restores overrides", () => {
    const { world, visibility, local, shown } = setup();
    world.updateLayer("B", { visible: false });
    visibility.override("voxel:C", false);

    const release = local.isolate("B");
    world.addLayer("D");
    assert.equal(shown(), "B");

    release();
    assert.equal(shown(), "AD");
  });

  test("applies existing overrides when created and on reset, pruning missing entries", () => {
    const store = new LayerVisibilityStore();
    store.override(kA, false);
    const { layers, editorMap, visibility, shown } = setup(store);
    assert.equal(shown(), "BC");

    visibility.override("object:Gone", false);
    layers.override("Stale", false);
    editorMap.emit("reset");

    assert.deepEqual([...layers.overrides.keys()], ["A"]);
    assert.deepEqual([...visibility.keys], [kA]);
  });

  test("stops applying overrides once disposed", () => {
    const { visibility, local, shown } = setup();

    local.dispose();
    visibility.override(kA, false);

    assert.equal(shown(), "ABC");
  });
});
