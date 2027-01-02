// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  at,
  component,
  MAP_ASSET
} from "../helpers/levels.ts";
import { SCRIPTED_COMPONENTS } from "../helpers/probeComponents.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";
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

function scriptEditing() {
  const loads: PromiseWithResolvers<void>[] = [];
  const loaded = new Set<string>();
  const scene = rigEditing({
    components: createSceneComponents(SCRIPTED_COMPONENTS),
    picked: script("hero"),
    assets: {
      resolve: <TValue>({ id }: AssetReferenceData) => (loaded.has(id) ? id as TValue : null),
      ready: () => {
        const load = Promise.withResolvers<void>();
        loads.push(load);

        return load.promise;
      }
    }
  });
  scene.document.addComponent("rig", component("logic", "Scripted", { behavior: "door" }, {
    script: script("door")
  }));

  return {
    ...scene,
    logic: () => scene.document.tree.component("logic"),
    settle: async(
      index: number,
      id?: string
    ) => {
      if (id !== undefined) {
        loaded.add(id);
      }
      loads[index].resolve();
      await setImmediate();
    }
  };
}

function script(
  id: string
): AssetReferenceData {
  return { id, kind: "script" };
}

describe("SceneActions on components whose asset fixes their data", () => {
  test("adds the component once its asset is ready, with the data it fixes", async() => {
    const { actions, components, settle } = scriptEditing();

    const added = actions.addComponent("empty", "Scripted");
    await setImmediate();
    assert.deepEqual(components("empty"), []);
    await settle(0, "hero");
    await added;

    assert.deepEqual(components("empty")[0].data, { behavior: "hero" });
    actions.undo();
    assert.deepEqual(components("empty"), []);
  });

  test("adds the component without that data when the asset does not load in time", async() => {
    const { actions, components, settle } = scriptEditing();

    const added = actions.addComponent("empty", "Scripted");
    await setImmediate();
    await settle(0);
    await added;

    assert.deepEqual(components("empty")[0].data, {});
    assert.deepEqual(components("empty")[0].assets, { script: script("hero") });
  });

  test("changes the asset and the data it fixes in one undo step", async() => {
    const { actions, logic, settle } = scriptEditing();

    const changed = actions.changeComponentAssets("logic", { script: script("hero") });
    await settle(0, "hero");

    assert.strictEqual(await changed, true);
    assert.deepEqual([logic()?.data, logic()?.assets], [{ behavior: "hero" }, { script: script("hero") }]);
    actions.undo();
    assert.deepEqual([logic()?.data, logic()?.assets], [{ behavior: "door" }, { script: script("door") }]);
  });

  test("keeps the last pick when an earlier one is ready after it", async() => {
    const { actions, logic, settle } = scriptEditing();

    const slow = actions.changeComponentAssets("logic", { script: script("hero") });
    const fast = actions.changeComponentAssets("logic", { script: script("lamp") });
    await settle(1, "lamp");
    await settle(0, "hero");

    assert.deepEqual(await Promise.all([slow, fast]), [false, true]);
    assert.deepEqual([logic()?.data, logic()?.assets], [{ behavior: "lamp" }, { script: script("lamp") }]);
  });

  test("clears the asset at once and keeps the data", () => {
    const { actions, logic } = scriptEditing();

    void actions.changeComponentAssets("logic", { script: null });

    assert.deepEqual([logic()?.data, logic()?.assets], [{ behavior: "door" }, { script: null }]);
  });
});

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

  test("keeps the connections of a duplicated component, pointing its own at the copy", () => {
    const { document, actions } = rigEditing();
    document.connect("light", { id: "self", signal: "lit", target: "light", method: "show" });
    document.connect("light", { id: "other", signal: "lit", target: "mesh", method: "show" });

    const [copyId] = actions.duplicateSelection();

    assert.deepEqual(document.tree.component(copyId)?.connections, [
      { id: "self", signal: "lit", target: copyId, method: "show" },
      { id: "other", signal: "lit", target: "mesh", method: "show" }
    ]);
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
