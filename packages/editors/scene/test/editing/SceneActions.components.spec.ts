// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { SCENE_HISTORY_SCOPE } from "../../src/features/history/sceneHistory.ts";
import {
  actorNames,
  componentTypes,
  createActions
} from "../helpers/editing/sceneActions.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";

describe("SceneActions on a focused component", () => {
  test("edits a focused component of its own but not one of an expanded instance", () => {
    const house = new SceneDocument();
    const doorId = house.addActor({
      name: "Door",
      components: [{ id: "knob", type: "Patched", data: {}, assets: {} }]
    });
    assert.ok(doorId !== null);
    const { document, selection, actions, live } = createActions(
      null,
      undefined,
      createPrefabScenes({ house }).scenes
    );
    const instanceId = document.addActor({ name: "House", prefab: { id: "house", kind: "scene" } });
    assert.ok(instanceId !== null);
    const rigId = document.addActor({
      name: "Rig",
      components: [{ id: "light", type: "Light", data: {}, assets: {} }]
    });
    assert.ok(rigId !== null);
    const knobId = `${instanceId}/knob`;
    assert.notStrictEqual(live.componentEntry(knobId), null);

    selection.focus({ ownerId: rigId, componentId: "light" });
    assert.strictEqual(actions.canEditSelection(), true);

    selection.focus({ ownerId: `${instanceId}/${doorId}`, componentId: knobId });
    assert.strictEqual(actions.canEditSelection(), false);
  });

  test("adds a component with its kind's initial data and focuses it", async() => {
    const { document, selection, actions } = createActions();
    const actorId = document.addActor({ name: "Rig" });
    assert.ok(actorId !== null);

    const id = await actions.addComponent(actorId, "Mesh");

    const actor = document.tree.actor(actorId);
    assert.ok(actor);
    assert.deepEqual(
      actor.components.map(({ type, data }) => [type, data]),
      [["Mesh", { castShadow: true, receiveShadow: true }]]
    );
    assert.deepEqual(
      [selection.ids, selection.focused],
      [[actorId], { ownerId: actorId, componentId: id }]
    );
  });

  test("fits a new rigid body's collider to the content of the actor it joins", async() => {
    const { document, actions } = createActions(null, undefined, undefined, {
      contentBounds: (id) => (id === crateId ?
        { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 1, z: 1 } } :
        null)
    });
    const crateId = document.addActor({ name: "Crate" });
    assert.ok(crateId !== null);
    const emptyId = document.addActor({ name: "Empty" });
    assert.ok(emptyId !== null);

    await actions.addComponent(crateId, "RigidBody");
    await actions.addComponent(emptyId, "RigidBody");

    const actor = document.tree.actor(crateId);
    assert.ok(actor);
    assert.deepEqual(actor.components[0].data, {
      colliders: [
        {
          shape: { type: "box", halfExtents: { x: 1, y: 0.5, z: 1 } },
          offset: { x: 0, y: 0.5, z: 0 },
          friction: 0.5,
          restitution: 0,
          density: 1,
          sensor: false,
          groups: { memberships: 0xFFFF, filter: 0xFFFF }
        }
      ]
    });
    const actorView = document.tree.actor(emptyId);
    assert.ok(actorView);
    assert.deepEqual(actorView.components[0].data, {});
  });

  test("duplicates the focused component right after it, leaving the actors alone", () => {
    const { document, selection, actions } = createActions();
    const actorId = document.addActor({
      name: "Rig",
      components: [
        { id: "light", type: "Light", data: { intensity: 2 }, assets: {} },
        { id: "mesh", type: "Mesh", data: {}, assets: {} }
      ]
    });
    assert.ok(actorId !== null);
    selection.focus({ ownerId: actorId, componentId: "light" });

    const [copyId] = actions.duplicateSelection();

    assert.deepEqual(actorNames(document), ["Rig"]);
    const actor = document.tree.actor(actorId);
    assert.ok(actor);
    const components = actor.components;
    assert.deepEqual(components.map(({ id }) => id), ["light", copyId, "mesh"]);
    assert.deepEqual(components[1].data, { intensity: 2 });
    assert.deepEqual(selection.focused, { ownerId: actorId, componentId: copyId });
  });

  test("removes the focused component and leaves its actor selected", () => {
    const { document, history, selection, actions } = createActions();
    const actorId = document.addActor({
      name: "Rig",
      components: [{ id: "light", type: "Light", data: {}, assets: {} }]
    });
    assert.ok(actorId !== null);
    selection.focus({ ownerId: actorId, componentId: "light" });

    actions.removeSelection();

    assert.deepEqual(actorNames(document), ["Rig"]);
    assert.deepEqual(componentTypes(document, actorId), []);
    assert.deepEqual([selection.ids, selection.focused], [[actorId], null]);
    history.undo(SCENE_HISTORY_SCOPE);
    assert.deepEqual(componentTypes(document, actorId), ["Light"]);
  });
});
