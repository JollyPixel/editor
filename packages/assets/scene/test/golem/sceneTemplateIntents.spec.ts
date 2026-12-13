// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KindMismatchError } from "@jolly-pixel/golem.kit";

// Import Internal Dependencies
import { openScene } from "../helpers/golem.ts";

describe("SceneAsset template intents", () => {
  test("adds an exported template with its components and children", async() => {
    const { scene } = await openScene();

    const [template, bulb] = await scene.addTemplates({
      templates: [{
        name: "Lamp",
        exported: true,
        components: [{ type: "Light" }],
        children: [{ name: "Bulb" }]
      }]
    });
    await scene.settled();

    const node = scene.tree.template(template.id);
    assert.ok(node);
    assert.deepEqual(
      [node.name, node.exported, node.components.map(({ type }) => type)],
      ["Lamp", true, ["Light"]]
    );
    assert.strictEqual(scene.tree.actor(bulb.id)?.parentId, template.id);
    assert.strictEqual(scene.tree.findTemplateId(bulb.id), template.id);
  });

  test("places instances of a template by name, each with its own transform", async() => {
    const { scene } = await openScene();
    const [template] = await scene.addTemplates({ templates: [{ name: "Crate" }] });

    const placed = await scene.placeInstances({
      template: "Crate",
      instances: [
        { transform: { position: { x: 2, y: 0, z: 0 } } },
        { name: "Big crate", transform: { scale: { x: 2, y: 2, z: 2 } } }
      ]
    });
    await scene.settled();

    assert.deepEqual(placed.map(({ name }) => name), ["Crate", "Big crate"]);
    const [first, second] = placed.map(({ id }) => {
      const actor = scene.tree.actor(id);
      assert.ok(actor);

      return actor;
    });
    assert.deepEqual(first.template, { id: template.id });
    assert.deepEqual(first.transform.position, { x: 2, y: 0, z: 0 });
    assert.deepEqual(second.transform.scale, { x: 2, y: 2, z: 2 });
  });

  test("places an instance of a template another scene shares", async() => {
    const { scene } = await openScene([{ id: "forest", kind: "scene", path: "scenes/forest.scene.json" }]);

    const [placed] = await scene.placeInstances({
      template: "tree-template",
      scene: "scenes/forest.scene.json",
      instances: [{ name: "Oak" }]
    });
    await scene.settled();

    assert.deepEqual(scene.tree.actor(placed.id)?.template, {
      id: "tree-template",
      scene: { id: "forest", kind: "scene" }
    });
  });

  test("refuses a template source that is not a scene", async() => {
    const { scene } = await openScene([{ id: "tree-model", kind: "model", path: "models/tree.obj" }]);

    await assert.rejects(
      scene.placeInstances({ template: "tree", scene: "tree-model", instances: [{}] }),
      KindMismatchError
    );
  });
});
