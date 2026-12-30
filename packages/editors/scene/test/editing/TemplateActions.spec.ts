// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { isSceneActor } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  at,
  component
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function lampScene(
  shell = true
) {
  const scene = createSceneEditing(undefined, { shell });
  const { document } = scene;
  document.addActor({ id: "room", name: "Room" });
  document.addActor({
    id: "lamp",
    name: "Lamp",
    parentId: "room",
    transform: { position: at(4, 0, 2) },
    components: [component("glow", "Patched", { label: "warm" })]
  });
  document.addActor({ id: "bulb", name: "Bulb", parentId: "lamp" });
  document.addTemplate({ id: "crate", name: "Crate" });

  return {
    ...scene,
    tree: document.tree
  };
}

describe("TemplateActions", () => {
  test("turns an actor into a template and an instance in its place, in one undo step", () => {
    const { tree, actions, templates, selection } = lampScene();

    const instanceId = templates.createFrom("lamp");
    assert.ok(instanceId !== null);

    const instance = tree.actor(instanceId);
    const [, template] = tree.templates();
    assert.strictEqual(tree.has("lamp"), false);
    assert.deepEqual(
      [instance?.template, instance?.parentId, instance?.transform.position],
      [{ id: template.id }, "room", at(4, 0, 2)]
    );
    assert.deepEqual(template.components.map(({ type }) => type), ["Patched"]);
    assert.deepEqual(tree.subtree(template.id).map(({ name }) => name), ["Lamp", "Bulb"]);
    assert.deepEqual(selection.ids, [instanceId]);
    assert.strictEqual(templates.canCreateFrom(instanceId), false);
    assert.strictEqual(templates.createFrom(instanceId), null);

    actions.undo();
    assert.strictEqual(tree.has("lamp"), true);
    assert.deepEqual(Array.from(tree.templates(), ({ id }) => id), ["crate"]);
  });

  test("places a selected instance named after its template", () => {
    const { tree, templates, selection } = lampScene();

    const instanceId = templates.place({ id: "crate" }, "room");

    assert.ok(instanceId !== null);
    const instance = tree.actor(instanceId);
    assert.deepEqual([instance?.name, instance?.parentId], ["Crate", "room"]);
    assert.deepEqual(selection.ids, [instanceId]);
  });

  test("unpacks an instance into plain actors with fresh ids, keeping its own components", () => {
    const { document, tree, templates } = lampScene();
    const instanceId = templates.createFrom("lamp");
    assert.ok(instanceId !== null);
    const [, { id: templateId }] = tree.templates();
    const [, { id: bulbId }] = tree.subtree(templateId);
    document.addComponent(instanceId, component("extra", "Patched"));

    assert.strictEqual(templates.unpack(instanceId), true);

    const [actor, child] = tree.subtree(instanceId).filter(isSceneActor);
    const [glow, extra] = actor.components;
    assert.strictEqual(actor.template, undefined);
    assert.deepEqual([glow.data, extra.id], [{ label: "warm" }, "extra"]);
    assert.strictEqual(tree.template(templateId)?.components.some(({ id }) => id === glow.id), false);
    assert.strictEqual(child.name, "Bulb");
    assert.notStrictEqual(child.id, bulbId);
    assert.strictEqual(child.id.includes("/"), false);
  });

  test("unpacks bindings onto the unpacked components, inside nested instances too", () => {
    const { document, templates } = createSceneEditing();
    document.addTemplate({
      id: "island",
      name: "Island",
      components: [component("terrain", "Patched")]
    });
    document.addTemplate({ id: "bay", name: "Bay" });
    document.addActor({ id: "nested", name: "Nested", parentId: "bay", template: { id: "island" } });
    document.addActor({
      name: "Water",
      parentId: "bay",
      components: [
        component("seabed", "Patched"),
        {
          ...component("water", "Patched"),
          bindings: {
            near: { component: "seabed", output: "slice" },
            far: { component: "nested/terrain", output: "slice" },
            root: { actor: "bay" },
            island: { actor: "nested" }
          }
        }
      ]
    });
    const instanceId = templates.place({ id: "bay" });
    assert.ok(instanceId !== null);

    assert.strictEqual(templates.unpack(instanceId), true);

    const actors = document.tree.subtree(instanceId).filter(isSceneActor);
    const nested = actors.find(({ name }) => name === "Nested");
    const water = actors.find(({ name }) => name === "Water");
    assert.ok(nested && water);
    const [seabed, surface] = water.components;
    assert.deepEqual(surface.bindings, {
      near: { component: seabed.id, output: "slice" },
      far: { component: `${nested.id}/terrain`, output: "slice" },
      root: { actor: instanceId },
      island: { actor: nested.id }
    });
  });

  test("restores the selection from outside the template when editing is done", () => {
    const { templates, selection, isolation } = lampScene();
    selection.select(["room"]);

    assert.strictEqual(templates.edit("crate"), true);
    assert.strictEqual(isolation.templateId, "crate");
    assert.deepEqual(selection.ids, ["crate"]);

    templates.done();
    assert.strictEqual(isolation.templateId, null);
    assert.deepEqual(selection.ids, ["room"]);
  });

  test("selects every instance of a template and leaves the template being edited", () => {
    const { templates, selection, isolation } = lampScene();
    const placed = [templates.place({ id: "crate" }), templates.place({ id: "crate" })];
    templates.edit("crate");

    assert.deepEqual(templates.selectInstances({ id: "crate" }), placed);
    assert.deepEqual(selection.ids, placed);
    assert.strictEqual(isolation.templateId, null);
  });

  test("duplicates and removes templates", () => {
    const { tree, templates } = lampScene();

    const copyId = templates.duplicate("crate");
    assert.ok(copyId !== null);
    assert.strictEqual(tree.template(copyId)?.name, "Crate (1)");

    assert.strictEqual(templates.remove("crate"), true);
    assert.strictEqual(tree.template("crate"), undefined);
    assert.strictEqual(templates.remove("room"), false);
  });

  test("opens a template of the scene in place and a shared one in its scene, given a shell", () => {
    const scene = { id: "library", kind: "scene" };
    const { templates, isolation, opened } = lampScene();

    assert.strictEqual(templates.canOpen({ id: "gone" }), false);
    assert.strictEqual(templates.open({ id: "crate" }), true);
    assert.strictEqual(isolation.templateId, "crate");
    assert.strictEqual(templates.open({ id: "tree", scene }), true);
    assert.deepEqual(opened, [[scene, "tree"]]);

    const alone = lampScene(false).templates;
    assert.strictEqual(alone.canOpen({ id: "tree", scene }), false);
    assert.strictEqual(alone.open({ id: "tree", scene }), false);
  });
});
