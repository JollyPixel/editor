// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  at,
  component,
  MAP_ASSET
} from "../helpers/levels.ts";
import {
  actorNames,
  createSceneEditing,
  type TestEditingOptions
} from "../helpers/sceneEditing.ts";

function rigEditing(
  options?: TestEditingOptions
) {
  const scene = createSceneEditing(undefined, options);
  const { document, selection } = scene;
  document.addActor({
    id: "rig",
    name: "Rig",
    components: [component("light", "Light", { intensity: 2 }), component("mesh", "Mesh")]
  });
  document.addActor({ id: "empty", name: "Empty" });
  selection.focus({ ownerId: "rig", componentId: "light" });

  return {
    ...scene,
    components: (id: string) => document.tree.actor(id)?.components ?? []
  };
}

describe("SceneActions on components", () => {
  test("adds a component with its picked asset, and none when the pick is cancelled", async() => {
    const picked = rigEditing({ picked: MAP_ASSET });
    const cancelled = rigEditing();

    await picked.actions.addComponent("empty", "Anchored");
    assert.deepEqual(picked.components("empty")[0].assets, { map: MAP_ASSET });

    assert.strictEqual(await cancelled.actions.addComponent("empty", "Anchored"), null);
    assert.deepEqual(cancelled.components("empty"), []);
    assert.deepEqual(cancelled.picks, ["voxelmap"]);
  });

  test("adds a component with its kind's initial data and focuses it", async() => {
    const { selection, actions, components, picks } = rigEditing();

    const id = await actions.addComponent("empty", "Mesh");

    assert.ok(id !== null);
    assert.deepEqual(components("empty"), [component(id, "Mesh", { castShadow: true, receiveShadow: true })]);
    assert.deepEqual([selection.ids, selection.focused], [["empty"], { ownerId: "empty", componentId: id }]);
    assert.deepEqual(picks, []);
  });

  test("fits a new rigid body's collider to the content of the actor it joins", async() => {
    const { actions, addBox, components } = rigEditing();
    addBox("rig", [2, 1, 2]).position.y = 0.5;

    await actions.addComponent("rig", "RigidBody");
    await actions.addComponent("empty", "RigidBody");

    assert.deepEqual(components("rig")[2].data, {
      colliders: [
        {
          shape: { type: "box", halfExtents: at(1, 0.5, 1) },
          offset: at(0, 0.5),
          friction: 0.5,
          restitution: 0,
          density: 1,
          sensor: false,
          groups: { memberships: 0xFFFF, filter: 0xFFFF }
        }
      ]
    });
    assert.deepEqual(components("empty")[0].data, {});
  });

  test("duplicates the focused component right after it, leaving the actors alone", () => {
    const { document, selection, actions, components } = rigEditing();

    const [copyId] = actions.duplicateSelection();

    assert.deepEqual(actorNames(document), ["Rig", "Empty"]);
    assert.deepEqual(components("rig").map(({ id }) => id), ["light", copyId, "mesh"]);
    assert.deepEqual(components("rig")[1].data, { intensity: 2 });
    assert.deepEqual(selection.focused, { ownerId: "rig", componentId: copyId });
  });

  test("removes the focused component and leaves its actor selected", () => {
    const { document, selection, actions, components } = rigEditing();

    actions.removeSelection();

    assert.deepEqual(actorNames(document), ["Rig", "Empty"]);
    assert.deepEqual(components("rig").map(({ id }) => id), ["mesh"]);
    assert.deepEqual([selection.ids, selection.focused], [["rig"], null]);
    actions.undo();
    assert.deepEqual(components("rig").map(({ id }) => id), ["light", "mesh"]);
  });
});
