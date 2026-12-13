// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LayerMask } from "../../../src/actor/LayerMask.ts";
import { sceneTemplates } from "../../../src/systems/scene/file/index.ts";
import { createInstance } from "../../helpers/scene/sceneInstance.ts";
import { createActorFile } from "../../helpers/scene/sceneFile.ts";

describe("Systems.SceneInstance layers", () => {
  test("puts an actor on the layers of its file, else on the default layer", () => {
    const { instance } = createInstance("play");

    instance.add([
      createActorFile("hud", { layers: 0b110 }),
      createActorFile("crate")
    ]);

    const hudActor = instance.actor("hud");
    assert.ok(hudActor);
    assert.deepEqual([...hudActor.layers.layers()], [1, 2]);
    const crateActor = instance.actor("crate");
    assert.ok(crateActor);
    assert.strictEqual(crateActor.layers, LayerMask.DEFAULT);
  });

  test("writes the layers of a file to a live actor", () => {
    const { instance } = createInstance("edit");
    const file = createActorFile("crate", { layers: 0b10 });
    instance.add([file]);

    instance.write("crate", { ...file, layers: 0b1000 });
    const crateActor = instance.actor("crate");
    assert.ok(crateActor);
    const moved = crateActor.layers.bits;
    instance.write("crate", { ...file, layers: undefined });

    assert.strictEqual(moved, 0b1000);
    assert.strictEqual(instance.actor("crate")?.layers, LayerMask.DEFAULT);
  });

  test("puts a template actor on the layers its instance overrides", () => {
    const templates = sceneTemplates({
      templates: [{
        id: "pine",
        name: "pine",
        components: [],
        actors: [createActorFile("trunk", { layers: 0b10 }), createActorFile("cone")]
      }]
    });
    const { instance } = createInstance("edit", { templates });
    instance.add([createActorFile("a", {
      template: { id: "pine" },
      overrides: { actors: { cone: { layers: 0b100 } } }
    })]);

    const trunkActor = instance.actor("a/trunk");
    assert.ok(trunkActor);
    assert.strictEqual(trunkActor.layers.bits, 0b10);
    const coneActor = instance.actor("a/cone");
    assert.ok(coneActor);
    assert.strictEqual(coneActor.layers.bits, 0b100);

    instance.override("a", undefined);

    assert.strictEqual(instance.actor("a/cone")?.layers, LayerMask.DEFAULT);
  });
});
