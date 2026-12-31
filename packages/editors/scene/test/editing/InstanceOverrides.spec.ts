// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ComponentChange } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import {
  houseLevel,
  lampLevel
} from "../helpers/levels.ts";
import { TestSceneAccess } from "../helpers/sceneAccess.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function overriddenHouse() {
  const { level, scenes } = houseLevel();
  const houseAccess = new TestSceneAccess();
  const editing = createSceneEditing(level, {
    scenes,
    sceneAccess: { house: houseAccess }
  });
  level.rename("home/door", "Front door");
  level.changeComponent("home/knob", new ComponentChange({ data: { label: "steel" } }));
  level.rename("home/room/lamp", "Hall lamp");

  return {
    ...editing,
    level,
    ...scenes,
    houseAccess
  };
}

describe("InstanceOverrides", () => {
  test("tells own actors, instances and expanded actors apart, a nested instance being expanded", () => {
    const { level, overrides } = overriddenHouse();
    level.addActor({ id: "post", name: "Lamp post" });
    const lamp = createSceneEditing(lampLevel()).overrides;

    assert.deepEqual(
      ["post", "home", "home/room"].map((id) => overrides.role(id)),
      ["own", "instance", "inner"]
    );
    assert.deepEqual(["lamp-1", "lamp-1/bulb"].map((id) => lamp.role(id)), ["instance", "inner"]);
    assert.deepEqual(
      ["post", "home/room", "home/gone"].map((id) => overrides.exists(id)),
      [true, true, false]
    );
    assert.strictEqual(overrides.applyLabel("home"), "Apply overrides to prefab");
    assert.strictEqual(lamp.applyLabel("lamp-1"), "Apply overrides to template");
  });

  test("reverts an inner actor with its components as one step, and the whole instance as another", () => {
    const { level, actions, overrides } = overriddenHouse();
    assert.strictEqual(overrides.componentOverridden("home/knob"), true);

    overrides.revertActor("home/door");
    assert.strictEqual(overrides.actorOverridden("home/door"), false);
    assert.strictEqual(overrides.componentOverridden("home/knob"), false);
    assert.deepEqual(level.tree.actor("home")?.overrides, {
      actors: { "room/lamp": { name: "Hall lamp" } }
    });

    overrides.revertActor("home");
    assert.strictEqual(level.tree.actor("home")?.overrides, undefined);

    actions.undo();
    assert.strictEqual(overrides.actorOverridden("home/room/lamp"), true);
    assert.strictEqual(overrides.actorOverridden("home/door"), false);

    actions.undo();
    assert.strictEqual(overrides.actorOverridden("home/door"), true);
    overrides.revertComponent("home/knob");
    assert.strictEqual(overrides.componentOverridden("home/knob"), false);
    assert.strictEqual(overrides.actorOverridden("home/door"), true);
  });

  test("applies overrides to the prefab, nested ones as overrides there, and undo restores them here", () => {
    const { level, house, room, actions, overrides } = overriddenHouse();

    overrides.applyToSource("home");

    assert.strictEqual(house.tree.actor("door")?.name, "Front door");
    assert.deepEqual(house.tree.component("knob")?.data, { label: "steel" });
    assert.deepEqual(house.tree.actor("room")?.overrides, {
      actors: { lamp: { name: "Hall lamp" } }
    });
    assert.strictEqual(room.tree.actor("lamp")?.name, "Lamp");
    assert.strictEqual(level.tree.actor("home")?.overrides, undefined);

    actions.undo();
    assert.strictEqual(overrides.actorOverridden("home"), true);
    assert.strictEqual(house.tree.actor("door")?.name, "Front door");
  });

  test("applies overrides to a template of the scene in one undo step", () => {
    const { document: { tree }, writes, actions, overrides } = createSceneEditing(lampLevel());
    writes.rename("lamp-1/bulb", "Warm bulb");
    writes.changeComponent("lamp-1/glow", new ComponentChange({ data: { label: "cold" } }));
    function read() {
      return [
        tree.actor("bulb")?.name,
        tree.component("glow")?.data.label,
        tree.actor("lamp-1")?.overrides !== undefined
      ];
    }

    assert.strictEqual(overrides.canApplyToSource("lamp-1"), true);
    overrides.applyToSource("lamp-1");
    assert.deepEqual(read(), ["Warm bulb", "cold", false]);

    actions.undo();
    assert.deepEqual(read(), ["Bulb", "warm", true]);
  });

  test("applies a binding to the prefab only when its source is inside the instance", () => {
    const { level, house, overrides } = overriddenHouse();
    level.changeComponentBindings("home/knob", {
      banks: { component: "terrain", output: "slice" }
    });
    assert.strictEqual(overrides.canApplyToSource("home"), false);

    level.changeComponentBindings("home/knob", {
      banks: { component: "home/yard/terrain", output: "slice" }
    });
    overrides.applyToSource("home");

    assert.deepEqual(house.tree.component("knob")?.bindings, {
      banks: { component: "yard/terrain", output: "slice" }
    });
    assert.strictEqual(level.tree.actor("home")?.overrides, undefined);
  });

  test("applies a reference to an actor inside the instance, or to the template root", () => {
    const { document, overrides } = createSceneEditing(lampLevel());
    document.changeComponentBindings("lamp-1/glow", {
      root: { actor: "lamp-1" },
      bulb: { actor: "lamp-1/bulb" }
    });
    overrides.applyToSource("lamp-1");
    assert.deepEqual(document.tree.component("glow")?.bindings, {
      root: { actor: "lamp" },
      bulb: { actor: "bulb" }
    });

    document.changeComponentBindings("lamp-1/glow", { bulb: { actor: "elsewhere" } });
    assert.strictEqual(overrides.canApplyToSource("lamp-1"), false);
  });

  test("applies connections to the prefab when what they call is inside the instance", () => {
    const { level, house, houseAccess, overrides } = overriddenHouse();
    const inside = { signal: "pulled", actor: "home/room", action: "hide" } as const;
    level.connect("home/knob", { signal: "pulled", target: "bell", method: "ring", id: "out" });
    assert.strictEqual(overrides.canApplyToSource("home"), false);

    level.reconnect("home/knob", "out", inside);
    houseAccess.withhold("signals");
    assert.strictEqual(overrides.canApplyToSource("home"), false);
    houseAccess.grant("signals", "components", "hierarchy", "instances");
    overrides.applyToSource("home");

    const [{ id: _id, ...connection }] = house.tree.component("knob")?.connections ?? [];
    assert.deepEqual(connection, { ...inside, actor: "room" });
    assert.strictEqual(level.tree.actor("home")?.overrides, undefined);
  });

  test("applies nothing while either scene refuses it, and tells when the prefab's access changes", () => {
    const { level, house, access, houseAccess, overrides } = overriddenHouse();
    access.withhold("instances");
    assert.strictEqual(overrides.canApplyToSource("home"), false);
    access.grant("instances");
    assert.strictEqual(overrides.canApplyToSource("home"), true);
    const before = structuredClone(level.tree.actor("home")?.overrides);
    let changes = 0;
    overrides.subscribe(() => changes++);
    houseAccess.withhold("components");

    assert.strictEqual(changes, 1);
    assert.strictEqual(overrides.canApplyToSource("home"), false);
    overrides.applyToSource("home");

    assert.strictEqual(house.tree.actor("door")?.name, "Door");
    assert.deepEqual(level.tree.actor("home")?.overrides, before);
  });
});
