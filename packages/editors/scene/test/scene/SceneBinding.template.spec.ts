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
  })!;
  const bulbId = level.addActor({ name: "Bulb", parentId: templateId })!;
  const instanceId = level.addActor({ name: "Lamp 1", template: { id: templateId } })!;
  const { binding, isolation } = createProbeBinding(level);

  return { level, templateId, bulbId, instanceId, binding, isolation };
}

describe("SceneBinding template instances", () => {
  test("gives an instance its template's components and children, and no actor to the template", () => {
    const { templateId, bulbId, instanceId, binding } = lampLevel();

    assert.strictEqual(binding.actor(templateId), null);
    assert.strictEqual(binding.actor(bulbId), null);
    assert.strictEqual(binding.actor(`${instanceId}/${bulbId}`)!.parent, binding.actor(instanceId));
    assert.ok(binding.component(`${instanceId}/glow`) !== null);
    assert.deepEqual(
      Array.from(binding.instanceComponents(instanceId), ({ id }) => id),
      [`${instanceId}/glow`]
    );
  });

  test("brings a template edit to every instance", () => {
    const { level, templateId, instanceId, binding } = lampLevel();
    const otherId = level.addActor({ name: "Lamp 2", template: { id: templateId } })!;

    const shadeId = level.addActor({ name: "Shade", parentId: templateId })!;
    level.changeComponent("glow", new ComponentChange({ data: { label: "cold" } }));

    for (const id of [instanceId, otherId]) {
      assert.strictEqual(binding.actor(`${id}/${shadeId}`)!.parent, binding.actor(id));
      assert.deepEqual(binding.componentEntry(`${id}/glow`)!.data, { label: "cold" });
    }
  });

  test("builds only the edited template, under document ids, while it is isolated", () => {
    const { templateId, bulbId, instanceId, binding, isolation } = lampLevel();

    isolation.enter(templateId);

    assert.strictEqual(binding.actor(instanceId), null);
    assert.strictEqual(binding.actor(bulbId)!.parent, binding.actor(templateId));
    assert.ok(binding.component("glow") !== null);

    isolation.exit();

    assert.strictEqual(binding.actor(templateId), null);
    assert.ok(binding.actor(instanceId) !== null);
  });

  test("expands a template shared by another scene and follows its changes", () => {
    const library = new SceneDocument();
    const templateId = library.addTemplate({ name: "Tree" })!;
    library.changeExported(templateId, true);
    const trunkId = library.addActor({ name: "Trunk", parentId: templateId })!;
    const level = new SceneDocument();
    const instanceId = level.addActor({
      name: "Tree",
      template: { id: templateId, scene: { id: "library", kind: "scene" } }
    })!;
    const { scenes } = createPrefabScenes({ library });
    const { binding } = createProbeBinding(level, scenes);

    assert.strictEqual(binding.actor(`${instanceId}/${trunkId}`)!.parent, binding.actor(instanceId));

    const leavesId = library.addActor({ name: "Leaves", parentId: templateId })!;

    assert.ok(binding.actor(`${instanceId}/${leavesId}`) !== null);
  });
});
