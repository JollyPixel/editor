// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ComponentChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { ActorWrites } from "../../src/editing/ActorWrites.ts";
import { InstanceOverrides } from "../../src/editing/InstanceOverrides.ts";
import {
  createSceneHistory,
  SCENE_HISTORY_SCOPE
} from "../../src/features/history/sceneHistory.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";
import { createProbeBinding } from "../helpers/probeComponents.ts";
import { sceneAccess } from "../helpers/sceneAccess.ts";

function overriddenLamp() {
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
  const { scenes } = createPrefabScenes();
  const { binding } = createProbeBinding(level, scenes);
  const history = createSceneHistory(level);
  const overrides = new InstanceOverrides({
    document: level,
    history,
    live: binding,
    prefabs: scenes,
    access: sceneAccess()
  });
  const writes = new ActorWrites(level, sceneAccess());
  writes.rename(`${instanceId}/${bulbId}`, "Warm bulb");
  writes.changeComponent(`${instanceId}/glow`, new ComponentChange({ data: { label: "cold" } }));

  return { level, templateId, bulbId, instanceId, history, overrides };
}

describe("InstanceOverrides on template instances", () => {
  test("treats a template instance as an instance and its content as inner", () => {
    const { bulbId, instanceId, overrides } = overriddenLamp();

    assert.strictEqual(overrides.role(instanceId), "instance");
    assert.strictEqual(overrides.role(`${instanceId}/${bulbId}`), "inner");
    assert.strictEqual(overrides.componentOverridden(`${instanceId}/glow`), true);
    assert.strictEqual(overrides.applyLabel(instanceId), "Apply overrides to template");
  });

  test("applies overrides to the template in one undo step", () => {
    const { level, bulbId, instanceId, history, overrides } = overriddenLamp();

    assert.strictEqual(overrides.canApplyToSource(instanceId), true);
    overrides.applyToSource(instanceId);

    const { tree } = level;
    const actor = tree.actor(bulbId);
    assert.ok(actor);
    assert.strictEqual(actor.name, "Warm bulb");
    const glowComponent = tree.component("glow");
    assert.ok(glowComponent);
    assert.deepEqual(glowComponent.data, { label: "cold" });
    const actorView = tree.actor(instanceId);
    assert.ok(actorView);
    assert.strictEqual(actorView.overrides, undefined);

    history.undo(SCENE_HISTORY_SCOPE);

    const undone = tree.actor(bulbId);
    assert.ok(undone);
    assert.strictEqual(undone.name, "Bulb");
    assert.deepEqual(tree.component("glow")?.data, { label: "warm" });
    const instance = tree.actor(instanceId);
    assert.ok(instance);
    assert.notStrictEqual(instance.overrides, undefined);
  });
});
