// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ComponentChange,
  OverrideChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  at,
  component,
  houseLevel,
  lampLevel
} from "../helpers/levels.ts";
import type { Probe } from "../helpers/probeComponents.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function createHouse() {
  const { level, scenes } = houseLevel();

  return {
    level,
    ...scenes,
    ...createSceneEditing(level, { scenes })
  };
}

describe("SceneBinding prefab instances", () => {
  test("expands an instance from its scene, picked as a whole, and follows that scene's changes", () => {
    const { house, binding, selection } = createHouse();
    const home = binding.actor("home");
    const door = binding.actor("home/door");
    assert.ok(door);
    assert.strictEqual(door.parent, home);
    assert.strictEqual(binding.findActorId(door.node.object3D), "home");
    selection.select(["home", "home/door"]);

    house.addActor({ id: "window", name: "Window", components: [component("probe", "Patched")] });
    assert.strictEqual(door.pendingForDestruction, true);
    assert.strictEqual(binding.actor("home/window")?.parent, home);
    assert.ok(binding.component("home/probe") !== null);
    assert.deepEqual(selection.ids, ["home", "home/door"]);

    house.remove("door");
    assert.deepEqual(selection.ids, ["home"]);
  });

  test("releases a scene and the scenes it includes once no instance references them", async() => {
    const { level, actions, selection, released } = createHouse();
    level.addActor({ id: "other", name: "Other house", prefab: { id: "house", kind: "scene" } });

    level.remove("other");
    await Promise.resolve();
    assert.deepEqual(released, []);

    selection.select(["home"]);
    actions.removeSelection();
    actions.undo();
    await Promise.resolve();
    assert.deepEqual(released, [], "added back in one step");

    level.remove("home");
    await Promise.resolve();
    assert.deepEqual(released.toSorted(), ["house", "room"]);
  });

  test("finds nothing for a missing scene and releases what it leased on dispose", () => {
    const { prefabs, released } = createSceneEditing(undefined, { scenes: { house: new SceneDocument() } });

    assert.strictEqual(prefabs.find("gone"), null);
    assert.deepEqual(prefabs.find("house"), { actors: [], templates: [] });

    prefabs.dispose();
    assert.deepEqual(released, ["house"]);
  });

  test("shows overrides on the live inner actors without rebuilding them, and drops them on undo", () => {
    const { document, history, writes, actions, binding } = createHouse();
    const door = binding.actor("home/door");
    assert.ok(door);
    function read() {
      return [
        door?.name,
        door?.transform.local.position.x,
        door?.layers.bits,
        (binding.component("home/knob") as Probe).label,
        binding.expandedActor("home/door")?.name,
        ...Array.from(binding.expandedActors("home/room"), ({ name }) => name)
      ];
    }

    history.record("scene", null, () => {
      writes.rename("home/door", "Front door");
      writes.transform("home/door", { position: at(3) });
      writes.changeLayers("home/door", 0b100);
      writes.changeComponent("home/knob", new ComponentChange({ data: { label: "steel" } }));
      writes.rename("home/room/lamp", "Hall lamp");
    });
    assert.strictEqual(binding.actor("home/door"), door);
    assert.deepEqual(read(), ["Front door", 3, 0b100, "steel", "Front door", "Hall lamp"]);

    actions.undo();
    assert.deepEqual(read(), ["Door", 0, 1, "brass", "Door", "Lamp"]);

    writes.changeLayers("home/door", 0b100);
    document.override(OverrideChange.actor({ id: "home", path: "door", unset: ["layers"] }));
    assert.strictEqual(door.layers.bits, 1);
  });

  test("routes writes on a document actor to the actor and on an inner actor to its instance", () => {
    const { level, writes } = createHouse();
    const commands: unknown[] = [];
    level.on("change", ({ command }) => commands.push(command));

    writes.rename("home", "Mansion");
    writes.changeVisibility("home/door", false);
    writes.changeComponent("home/knob", new ComponentChange({ unset: ["label"] }));
    writes.writeComponent("home/knob", { assets: { map: null } });

    assert.deepEqual(commands, [
      { action: "node-renamed", id: "home", name: "Mansion" },
      { action: "actor-overridden", id: "home", path: "door", set: { visible: false } },
      { action: "component-overridden", id: "home", path: "knob", unset: { data: ["label"] } },
      { action: "component-overridden", id: "home", path: "knob", set: { assets: { map: null } } }
    ]);
  });
});

describe("SceneBinding template instances", () => {
  test("gives every instance its template's components and children, but not the template itself", () => {
    const { document, binding } = createSceneEditing(lampLevel());
    document.addActor({ id: "lamp-2", name: "Lamp 2", template: { id: "lamp" } });
    assert.deepEqual(["lamp", "bulb"].map((id) => binding.actor(id)), [null, null]);

    document.addActor({ id: "shade", name: "Shade", parentId: "lamp" });
    document.changeComponent("glow", new ComponentChange({ data: { label: "cold" } }));

    for (const id of ["lamp-1", "lamp-2"]) {
      const instance = binding.actor(id);
      assert.ok(instance);
      for (const child of ["bulb", "shade"]) {
        assert.strictEqual(binding.actor(`${id}/${child}`)?.parent, instance);
      }
      assert.strictEqual((binding.component(`${id}/glow`) as Probe).label, "cold");
      assert.deepEqual(
        Array.from(binding.instanceComponents(id), (entry) => [entry.id, entry.data]),
        [[`${id}/glow`, { label: "cold" }]]
      );
    }
  });

  test("builds only the edited template, under document ids, while it is isolated", () => {
    const { document, binding, isolation } = createSceneEditing(lampLevel());
    document.addTemplate({ id: "crate", name: "Crate" });

    isolation.enter("lamp");
    assert.deepEqual(["lamp-1", "crate"].map((id) => binding.actor(id)), [null, null]);
    const lamp = binding.actor("lamp");
    assert.ok(lamp);
    assert.strictEqual(binding.actor("bulb")?.parent, lamp);
    assert.ok(binding.component("glow") !== null);

    isolation.exit();
    assert.strictEqual(binding.actor("lamp"), null);
    assert.ok(binding.actor("lamp-1") !== null);
  });

  test("expands a template shared by another scene and follows its changes", () => {
    const library = lampLevel();
    library.changeExported("lamp", true);
    const { document, binding } = createSceneEditing(undefined, { scenes: { library } });
    document.addActor({
      id: "remote",
      name: "Remote",
      template: { id: "lamp", scene: { id: "library", kind: "scene" } }
    });

    library.addActor({ id: "shade", name: "Shade", parentId: "lamp" });

    const remote = binding.actor("remote");
    assert.ok(remote);
    for (const id of ["remote/bulb", "remote/shade"]) {
      assert.strictEqual(binding.actor(id)?.parent, remote, id);
    }
  });
});
