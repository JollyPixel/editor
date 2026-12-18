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

function overriddenHouse() {
  const room = new SceneDocument();
  const lampId = room.addActor({ name: "Lamp" });
  assert.ok(lampId !== null);
  const house = new SceneDocument();
  const doorId = house.addActor({
    name: "Door",
    components: [{ id: "knob", type: "Patched", data: { label: "brass" }, assets: {} }]
  });
  assert.ok(doorId !== null);
  const roomId = house.addActor({ name: "Room", prefab: { id: "room", kind: "scene" } });
  assert.ok(roomId !== null);
  const level = new SceneDocument();
  const instanceId = level.addActor({ name: "House", prefab: { id: "house", kind: "scene" } });
  assert.ok(instanceId !== null);
  const houseAccess = sceneAccess();
  const { scenes } = createPrefabScenes({ house, room }, { house: houseAccess });
  const { binding } = createProbeBinding(level, scenes);
  const history = createSceneHistory(level);
  const access = sceneAccess();
  const overrides = new InstanceOverrides({
    document: level,
    history,
    live: binding,
    prefabs: scenes,
    access
  });

  const writes = new ActorWrites(level, sceneAccess());
  writes.rename(`${instanceId}/${doorId}`, "Front door");
  writes.changeComponent(`${instanceId}/knob`, new ComponentChange({ data: { label: "steel" } }));
  writes.rename(`${instanceId}/${roomId}/${lampId}`, "Hall lamp");

  return {
    level,
    house,
    room,
    doorId,
    roomId,
    lampId,
    instanceId,
    history,
    overrides,
    access,
    houseAccess
  };
}

describe("InstanceOverrides", () => {
  test("tells own actors, instances and expanded actors apart, a nested instance being expanded", () => {
    const { level, roomId, instanceId, overrides } = overriddenHouse();
    const ownId = level.addActor({ name: "Lamp post" });
    assert.ok(ownId !== null);

    assert.strictEqual(overrides.role(ownId), "own");
    assert.strictEqual(overrides.role(instanceId), "instance");
    assert.strictEqual(overrides.role(`${instanceId}/${roomId}`), "inner");
    assert.strictEqual(overrides.exists(`${instanceId}/${roomId}`), true);
    assert.strictEqual(overrides.exists(`${instanceId}/gone`), false);
  });

  test("reverts an inner actor with its components as one step, and the whole instance as another", () => {
    const { level, doorId, roomId, lampId, instanceId, history, overrides } = overriddenHouse();
    const doorPath = `${instanceId}/${doorId}`;

    assert.strictEqual(overrides.componentOverridden(`${instanceId}/knob`), true);
    overrides.revertActor(doorPath);

    assert.strictEqual(overrides.actorOverridden(doorPath), false);
    assert.strictEqual(overrides.componentOverridden(`${instanceId}/knob`), false);
    assert.deepEqual(level.tree.actor(instanceId)?.overrides, {
      actors: { [`${roomId}/${lampId}`]: { name: "Hall lamp" } }
    });

    overrides.revertActor(instanceId);
    assert.strictEqual(level.tree.actor(instanceId)?.overrides, undefined);

    history.undo(SCENE_HISTORY_SCOPE);
    assert.strictEqual(overrides.actorOverridden(`${instanceId}/${roomId}/${lampId}`), true);
  });

  test("applies overrides to the prefab, nested ones as overrides there, and undo restores them here", () => {
    const { level, house, room, doorId, roomId, lampId, instanceId, history, overrides } = overriddenHouse();

    overrides.applyToSource(instanceId);

    assert.strictEqual(house.tree.actor(doorId)?.name, "Front door");
    assert.deepEqual(house.tree.component("knob")?.data, { label: "steel" });
    assert.deepEqual(house.tree.actor(roomId)?.overrides, {
      actors: { [lampId]: { name: "Hall lamp" } }
    });
    assert.strictEqual(room.tree.actor(lampId)?.name, "Lamp");
    assert.strictEqual(level.tree.actor(instanceId)?.overrides, undefined);

    history.undo(SCENE_HISTORY_SCOPE);
    assert.strictEqual(overrides.actorOverridden(instanceId), true);
    assert.strictEqual(house.tree.actor(doorId)?.name, "Front door");
  });

  test("applies a binding to the prefab only when its source is inside the instance", () => {
    const { level, house, instanceId, overrides } = overriddenHouse();
    const writes = new ActorWrites(level, sceneAccess());
    writes.changeComponentBindings(`${instanceId}/knob`, {
      banks: { component: "terrain", output: "slice" }
    });
    assert.strictEqual(overrides.canApplyToSource(instanceId), false);

    writes.changeComponentBindings(`${instanceId}/knob`, {
      banks: { component: `${instanceId}/yard/terrain`, output: "slice" }
    });
    overrides.applyToSource(instanceId);

    assert.deepEqual(house.tree.component("knob")?.bindings, {
      banks: { component: "yard/terrain", output: "slice" }
    });
    assert.strictEqual(level.tree.actor(instanceId)?.overrides, undefined);
  });

  test("neither reverts nor applies overrides without \"instances\"", () => {
    const { level, house, doorId, instanceId, access, overrides } = overriddenHouse();
    const before = structuredClone(level.tree.actor(instanceId)?.overrides);
    access.withhold("instances");

    overrides.revertActor(instanceId);
    overrides.applyToSource(instanceId);

    assert.deepEqual(level.tree.actor(instanceId)?.overrides, before);
    assert.strictEqual(house.tree.actor(doorId)?.name, "Door");
  });

  test("applies nothing while the prefab refuses an override, and tells when that changes", () => {
    const { level, house, doorId, instanceId, houseAccess, overrides } = overriddenHouse();
    const before = structuredClone(level.tree.actor(instanceId)?.overrides);
    let changes = 0;
    overrides.subscribe(() => changes++);
    houseAccess.withhold("components");

    assert.strictEqual(changes, 1);
    assert.strictEqual(overrides.canApplyToSource(instanceId), false);
    overrides.applyToSource(instanceId);

    assert.strictEqual(house.tree.actor(doorId)?.name, "Door");
    assert.deepEqual(level.tree.actor(instanceId)?.overrides, before);
  });
});
