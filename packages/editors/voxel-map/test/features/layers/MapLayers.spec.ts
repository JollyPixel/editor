// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  ObjectLayerRef,
  ObjectRef
} from "../../../src/state/index.ts";
import {
  createLayeredWorld,
  DOOR,
  granted,
  layerNames,
  objectsIn,
  setupLayers,
  SPAWNS,
  TRIGGERS,
  voxelRef
} from "../../helpers/mapLayers.ts";
import {
  cell,
  fillLayer
} from "../../helpers/voxels.ts";

describe("MapLayers", () => {
  test("adds a voxel layer, an object layer and an object at the focus", () => {
    const { world, layers, selection } = setupLayers();
    const focus = cell(3.4, 1, -2.6);
    assert.deepEqual(layers.defaultNames(), {
      "voxel-layer": "Layer 4",
      "object-layer": "Objects 3",
      object: "Object"
    });

    layers.create(focus, { kind: "voxel-layer", name: "Top" });
    assert.deepEqual(selection.current, voxelRef("Top"));
    layers.create(focus, { kind: "object", name: "Nowhere" });

    layers.create(focus, { kind: "object-layer", name: "Doors" });
    assert.deepEqual(selection.current, new ObjectLayerRef("Doors"));
    assert.deepEqual(objectsIn(world, "Doors"), []);

    layers.create(focus, { kind: "object", name: "Gate" });
    const [gate] = objectsIn(world, "Doors");
    assert.deepEqual([gate.name, gate.x, gate.z], ["Gate", 3, -3]);
    assert.deepEqual(selection.current, new ObjectRef("Doors", gate.id));
  });

  test("removes an object at once and a layer once confirmed", async() => {
    const prompts: string[] = [];
    const { world, layers } = setupLayers(undefined, undefined, ({ message }) => {
      prompts.push(message);

      return Promise.resolve(message.includes("\"A\""));
    });

    await layers.remove(DOOR);
    await layers.remove(voxelRef("B"));
    await layers.remove(voxelRef("A"));

    assert.equal(prompts.length, 2);
    assert.deepEqual(objectsIn(world, "Triggers"), []);
    assert.deepEqual(layerNames(world), ["C", "B"]);
  });

  test("renames and locks objects only", () => {
    const { world, layers } = setupLayers();

    layers.rename(DOOR, "Gate");
    layers.lock(DOOR, true);
    layers.rename(voxelRef("A"), "Renamed");

    const [door] = objectsIn(world, "Triggers");
    assert.deepEqual([door.name, door.locked], ["Gate", true]);
    assert.deepEqual(layerNames(world), ["C", "B", "A"]);
  });

  test("selects the clone of a voxel layer or an object", () => {
    const { world, layers, selection } = setupLayers();

    layers.clone(voxelRef("A"));
    assert.equal(selection.voxelLayer, "A (1)");
    assert.equal(world.layers().length, 4);

    layers.clone(DOOR);
    const [original, clone] = objectsIn(world, "Triggers");
    assert.notEqual(clone.id, original.id);
    assert.deepEqual({ ...clone, id: original.id }, original);
    assert.deepEqual(selection.object, new ObjectRef("Triggers", clone.id));
  });

  test("merges into the given target and selects it", async() => {
    const { world, layers, selection } = setupLayers();

    await layers.mergeInto(voxelRef("C"), "A");

    assert.deepEqual(layerNames(world), ["B", "A"]);
    assert.equal(selection.voxelLayer, "A");
  });

  test("merges nothing into itself, an unknown layer or past a refused warning", async() => {
    let prompts = 0;
    const { world, layers } = setupLayers(undefined, undefined, () => {
      prompts++;

      return Promise.resolve(false);
    });
    world.updateLayer("C", { visible: false });

    for (const target of ["C", "NoSuch", "A"]) {
      await layers.mergeInto(voxelRef("C"), target);
    }

    assert.equal(prompts, 1);
    assert.deepEqual(layerNames(world), ["C", "B", "A"]);
  });

  test("bounds a voxel layer by its voxels and objects by their area", () => {
    const { world, layers } = setupLayers();
    fillLayer(world, "A", { "2,1,3": 1 });
    world.objectLayers.addObject("Triggers", {
      id: "wide",
      name: "Wide",
      visible: true,
      x: 4,
      y: 0,
      z: 0,
      width: 2,
      height: 3
    });

    for (const [ref, min, max] of [
      [voxelRef("A"), [2, 1, 3], [3, 2, 4]],
      [TRIGGERS, [0, 0, 0], [6, 1, 3]],
      [DOOR, [0, 0, 0], [1, 1, 1]]
    ] as const) {
      const bounds = layers.bounds(ref);
      assert.deepEqual([bounds?.min.toArray(), bounds?.max.toArray()], [min, max], ref.key);
    }
    for (const ref of [voxelRef("B"), SPAWNS, new ObjectRef("Triggers", "gone")]) {
      assert.equal(layers.bounds(ref), null, ref.key);
    }
  });

  test("moves an object into another object layer with the objects grant", () => {
    const world = createLayeredWorld();

    setupLayers(world, granted("layers")).layers.moveTo(DOOR, "Spawns");
    assert.deepEqual(objectsIn(world, "Spawns"), []);

    setupLayers(world, granted("objects")).layers.moveTo(DOOR, "Spawns");
    assert.deepEqual(objectsIn(world, "Triggers"), []);
    assert.equal(objectsIn(world, "Spawns")[0].id, "door");
  });

  test("edits only the entries the role can write", async() => {
    const { world, layers } = setupLayers(undefined, granted("objects"), () => Promise.resolve(true));

    layers.create(cell(0, 0, 0), { kind: "voxel-layer", name: "Top" });
    layers.clone(voxelRef("A"));
    await layers.remove(voxelRef("A"));
    await layers.mergeInto(voxelRef("C"), "A");
    layers.reparent({
      movedIds: [voxelRef("C").key],
      targetId: voxelRef("A").key,
      where: "below"
    });
    assert.deepEqual(layerNames(world), ["C", "B", "A"]);

    layers.rename(DOOR, "Gate");
    assert.equal(objectsIn(world, "Triggers")[0].name, "Gate");
  });

  test("selects an entry on creation, moves off a removed layer, until disposed", () => {
    const { world, layers, selection } = setupLayers();
    assert.notEqual(selection.current, null);

    selection.selectVoxelLayer("B");
    world.removeLayer("B");
    assert.notEqual(selection.current, null);
    assert.notEqual(selection.voxelLayer, "B");

    selection.selectVoxelLayer("C");
    layers.dispose();
    world.removeLayer("C");
    assert.equal(selection.voxelLayer, "C");
  });
});
