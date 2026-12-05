// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  createSceneHistory,
  SCENE_HISTORY_SCOPE
} from "../../src/features/history/sceneHistory.ts";
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { createTemplateEditing } from "../helpers/editing/templateEditing.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";
import { createProbeBinding } from "../helpers/probeComponents.ts";
import { sceneAccess } from "../helpers/sceneAccess.ts";

function templateScene(
  document = new SceneDocument()
) {
  const prefabs = createPrefabScenes().scenes;
  const { binding, isolation } = createProbeBinding(document, prefabs);
  const history = createSceneHistory(document);
  const selection = new SelectionStore(document, binding);
  const access = sceneAccess();
  const editing = createTemplateEditing({
    document,
    history,
    selection,
    isolation,
    prefabs,
    live: binding,
    access
  });

  return { document, history, selection, access, binding, ...editing };
}

function lampScene() {
  const document = new SceneDocument();
  const roomId = document.addActor({ name: "Room" })!;
  const lampId = document.addActor({
    name: "Lamp",
    parentId: roomId,
    transform: { position: { x: 4, y: 0, z: 2 } },
    components: [{ id: "glow", type: "Patched", data: { label: "warm" }, assets: {} }]
  })!;
  const bulbId = document.addActor({ name: "Bulb", parentId: lampId })!;

  return { ...templateScene(document), roomId, lampId, bulbId };
}

describe("TemplateActions", () => {
  test("turns an actor into a template and an instance in its place, in one undo step", () => {
    const { document, history, templates, selection, roomId, lampId } = lampScene();

    const instanceId = templates.createFrom(lampId)!;

    const { tree } = document;
    const instance = tree.actor(instanceId)!;
    const [template] = Array.from(tree.templates());
    assert.strictEqual(tree.has(lampId), false);
    assert.deepEqual(instance.template, { id: template.id });
    assert.strictEqual(instance.parentId, roomId);
    assert.deepEqual(instance.transform.position, { x: 4, y: 0, z: 2 });
    assert.deepEqual(template.components.map(({ type }) => type), ["Patched"]);
    assert.deepEqual(tree.subtree(template.id).map(({ name }) => name), ["Lamp", "Bulb"]);
    assert.deepEqual(selection.ids, [instanceId]);

    history.undo(SCENE_HISTORY_SCOPE);

    assert.strictEqual(tree.has(lampId), true);
    assert.deepEqual(Array.from(tree.templates()), []);
  });

  test("refuses to make a template from an instance", () => {
    const { templates, lampId } = lampScene();
    const instanceId = templates.createFrom(lampId)!;

    assert.strictEqual(templates.canCreateFrom(instanceId), false);
    assert.strictEqual(templates.createFrom(instanceId), null);
  });

  test("places a selected instance named after its template", () => {
    const { document, templates, selection, roomId } = lampScene();
    const templateId = document.addTemplate({ name: "Crate" })!;

    const instanceId = templates.place({ id: templateId }, roomId)!;

    const instance = document.tree.actor(instanceId)!;
    assert.strictEqual(instance.name, "Crate");
    assert.strictEqual(instance.parentId, roomId);
    assert.deepEqual(selection.ids, [instanceId]);
  });

  test("unpacks an instance into plain actors with fresh ids, keeping its own components", () => {
    const { document, templates, lampId, bulbId } = lampScene();
    const instanceId = templates.createFrom(lampId)!;
    document.addComponent(instanceId, { id: "extra", type: "Patched", data: {}, assets: {} });

    assert.strictEqual(templates.unpack(instanceId), true);

    const { tree } = document;
    const actor = tree.actor(instanceId)!;
    const [child] = tree.subtree(instanceId).slice(1);
    assert.strictEqual(actor.template, undefined);
    assert.deepEqual(actor.components.map(({ id }) => id).slice(1), ["extra"]);
    assert.notStrictEqual(actor.components[0].id, "glow");
    assert.strictEqual(child.name, "Bulb");
    assert.notStrictEqual(child.id, bulbId);
  });

  test("restores the selection from outside the template when editing is done", () => {
    const { document, templates, selection, isolation, roomId } = lampScene();
    const templateId = document.addTemplate({ name: "Crate" })!;
    selection.select([roomId]);

    assert.strictEqual(templates.edit(templateId), true);
    assert.strictEqual(isolation.templateId, templateId);
    assert.deepEqual(selection.ids, [templateId]);

    templates.done();

    assert.strictEqual(isolation.templateId, null);
    assert.deepEqual(selection.ids, [roomId]);
  });

  test("selects every instance of a template and leaves the template being edited", () => {
    const { document, templates, selection, isolation } = lampScene();
    const templateId = document.addTemplate({ name: "Crate" })!;
    const first = templates.place({ id: templateId })!;
    const second = templates.place({ id: templateId })!;
    templates.edit(templateId);

    assert.deepEqual(templates.selectInstances({ id: templateId }), [first, second]);
    assert.deepEqual(selection.ids, [first, second]);
    assert.strictEqual(isolation.templateId, null);
  });

  test("duplicates and removes templates", () => {
    const { document, templates } = lampScene();
    const templateId = document.addTemplate({ name: "Crate" })!;

    const copyId = templates.duplicate(templateId)!;

    assert.strictEqual(document.tree.template(copyId)!.name, "Crate (1)");
    assert.strictEqual(templates.remove(templateId), true);
    assert.strictEqual(document.tree.template(templateId), undefined);
  });

  test("changes nothing without the hierarchy capability", () => {
    const { document, templates, access, lampId } = lampScene();
    const templateId = document.addTemplate({ name: "Crate" })!;
    access.withhold("hierarchy");

    assert.strictEqual(templates.create(), null);
    assert.strictEqual(templates.createFrom(lampId), null);
    assert.strictEqual(templates.place({ id: templateId }), null);
    assert.strictEqual(templates.changeExported(templateId, true), false);
    assert.strictEqual(templates.remove(templateId), false);
  });
});
