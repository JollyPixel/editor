// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { makeObject } from "../../helpers/fakes.ts";
import { makeWorld } from "../../helpers/world.ts";

function makeObjectLayers() {
  const { world, commands } = makeWorld();
  const { objectLayers } = world;
  objectLayers.add("From");
  objectLayers.add("To");
  objectLayers.addObject("From", makeObject());
  commands.length = 0;

  return { world, objectLayers, commands };
}

describe("VoxelWorld object layers", () => {
  it("find, update and move the object itself rather than a copy", () => {
    const { objectLayers } = makeObjectLayers();
    const object = objectLayers.get("From")?.objects[0];
    assert.ok(object);
    assert.equal(objectLayers.findObject("From", "obj1"), object);
    assert.equal(objectLayers.updateObject("From", "obj1", { x: 5 }), true);
    assert.equal(object.x, 5);
    assert.equal(objectLayers.moveObject("From", "obj1", "To"), true);
    assert.deepEqual(objectLayers.get("From")?.objects, []);
    assert.equal(objectLayers.get("To")?.objects[0], object);
  });

  it("reorders siblings without replacing them or emitting redundant edits", () => {
    const { objectLayers, commands } = makeObjectLayers();
    const first = objectLayers.findObject("From", "obj1");
    const second = makeObject({ id: "obj2" });
    const third = makeObject({ id: "obj3" });
    objectLayers.addObject("From", second);
    objectLayers.addObject("From", third);
    commands.length = 0;

    assert.equal(objectLayers.reorderObject("From", "obj1", "obj3", "after"), true);
    assert.deepEqual(objectLayers.get("From")?.objects, [second, third, first]);
    assert.equal(objectLayers.findObject("From", "obj1"), first);

    assert.equal(objectLayers.reorderObject("From", "obj1", "obj3", "after"), false);
    assert.equal(objectLayers.reorderObject("From", "obj2", "obj3", "before"), false);
    assert.equal(objectLayers.reorderObject("From", "obj2", "obj2", "after"), false);
    assert.equal(commands.length, 1);
  });

  it("report an edit of an unknown layer or object without emitting it", () => {
    const { objectLayers, commands } = makeObjectLayers();
    const before = structuredClone(objectLayers.toArray());
    for (const edited of [
      objectLayers.reorderObject("NoSuch", "obj1", "obj2", "before"),
      objectLayers.reorderObject("From", "obj1", "gone", "after"),
      objectLayers.reorderObject("From", "gone", "obj1", "before"),
      objectLayers.moveObject("NoSuch", "obj1", "To"),
      objectLayers.moveObject("From", "obj1", "NoSuch"),
      objectLayers.moveObject("From", "nope", "To"),
      objectLayers.moveObject("From", "obj1", "From"),
      objectLayers.updateObject("NoSuch", "obj1", { x: 5 }),
      objectLayers.updateObject("From", "nope", { x: 5 }),
      objectLayers.addObject("NoSuch", makeObject()),
      objectLayers.removeObject("From", "nope"),
      objectLayers.update("NoSuch", { visible: false }),
      objectLayers.remove("NoSuch")
    ]) {
      assert.equal(edited, false);
    }
    assert.equal(objectLayers.findObject("To", "obj1"), undefined);
    assert.equal(objectLayers.findObject("NoSuch", "obj1"), undefined);
    assert.deepEqual(objectLayers.toArray(), before);
    assert.deepEqual(commands, []);
  });

  it("restore without a command, copying their lists and keeping ids unique", () => {
    const { world, objectLayers, commands } = makeObjectLayers();
    const objects = [makeObject()];
    const layer = { id: "obj_layer_2", name: "Spawns", visible: false, order: 3, objects };
    objectLayers.restore([layer]);
    assert.deepEqual([...objectLayers], [layer]);
    assert.notEqual(objectLayers.get("Spawns")?.objects, objects);
    assert.deepEqual(commands, []);
    assert.equal(objectLayers.add("Triggers").id, "obj_layer_3");
    world.clear();
    assert.equal(objectLayers.size, 0);
  });
});
