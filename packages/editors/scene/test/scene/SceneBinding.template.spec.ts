// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ComponentChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { createPrefabScenes } from "../helpers/prefabScenes.ts";
import { createProbeBinding } from "../helpers/probeComponents.ts";

function lampLevel() {
  const level = new SceneDocument();
  const templateId = level.addTemplate({
    name: "Lamp",
    components: [{ id: "glow", type: "Patched", data: { label: "warm" }, assets: {} }]
  });
  assert.ok(templateId !== null);
  const bulbId = level.addActor({ name: "Bulb", parentId: templateId });
  assert.ok(bulbId !== null);
  const instanceId = level.addActor({ name: "Lamp 1", template: { id: templateId } });
  assert.ok(instanceId !== null);
  const { binding, isolation } = createProbeBinding(level);

  return { level, templateId, bulbId, instanceId, binding, isolation };
}

describe("SceneBinding template instances", () => {
  test("gives an instance its template's components and children, and no actor to the template", () => {
    const { templateId, bulbId, instanceId, binding } = lampLevel();

    assert.strictEqual(binding.actor(templateId), null);
    assert.strictEqual(binding.actor(bulbId), null);
    const actor = binding.actor(`${instanceId}/${bulbId}`);
    assert.ok(actor);
    assert.strictEqual(actor.parent, binding.actor(instanceId));
    assert.ok(binding.component(`${instanceId}/glow`) !== null);
    assert.deepEqual(
      Array.from(binding.instanceComponents(instanceId), ({ id }) => id),
      [`${instanceId}/glow`]
    );
  });

  test("brings a template edit to every instance", () => {
    const { level, templateId, instanceId, binding } = lampLevel();
    const otherId = level.addActor({ name: "Lamp 2", template: { id: templateId } });
    assert.ok(otherId !== null);

    const shadeId = level.addActor({ name: "Shade", parentId: templateId });
    assert.ok(shadeId !== null);
    level.changeComponent("glow", new ComponentChange({ data: { label: "cold" } }));

    for (const id of [instanceId, otherId]) {
      const actor = binding.actor(`${id}/${shadeId}`);
      assert.ok(actor);
      assert.strictEqual(actor.parent, binding.actor(id));
      const componentEntry = binding.componentEntry(`${id}/glow`);
      assert.ok(componentEntry);
      assert.deepEqual(componentEntry.data, { label: "cold" });
    }
  });

  test("builds only the edited template, under document ids, while it is isolated", () => {
    const { templateId, bulbId, instanceId, binding, isolation } = lampLevel();

    isolation.enter(templateId);

    assert.strictEqual(binding.actor(instanceId), null);
    const actor = binding.actor(bulbId);
    assert.ok(actor);
    assert.strictEqual(actor.parent, binding.actor(templateId));
    assert.ok(binding.component("glow") !== null);

    isolation.exit();

    assert.strictEqual(binding.actor(templateId), null);
    assert.ok(binding.actor(instanceId) !== null);
  });

  test("expands a template shared by another scene and follows its changes", () => {
    const library = new SceneDocument();
    const templateId = library.addTemplate({ name: "Tree" });
    assert.ok(templateId !== null);
    library.changeExported(templateId, true);
    const trunkId = library.addActor({ name: "Trunk", parentId: templateId });
    assert.ok(trunkId !== null);
    const level = new SceneDocument();
    const instanceId = level.addActor({
      name: "Tree",
      template: { id: templateId, scene: { id: "library", kind: "scene" } }
    });
    assert.ok(instanceId !== null);
    const { scenes } = createPrefabScenes({ library });
    const { binding } = createProbeBinding(level, scenes);

    const actor = binding.actor(`${instanceId}/${trunkId}`);
    assert.ok(actor);
    assert.strictEqual(actor.parent, binding.actor(instanceId));

    const leavesId = library.addActor({ name: "Leaves", parentId: templateId });
    assert.ok(leavesId !== null);

    assert.ok(binding.actor(`${instanceId}/${leavesId}`) !== null);
  });
});
