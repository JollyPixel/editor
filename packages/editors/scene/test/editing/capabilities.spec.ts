// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ComponentChange } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneCapability } from "#src/access/SceneAccess.ts";
import {
  at,
  component,
  houseLevel
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

type Editing = ReturnType<typeof createSceneEditing>;

// CONSTANTS
const kChange = new ComponentChange({ data: { label: "b" } });
const kLatch = { ownerId: "gate", componentId: "latch" };
const kSignal = { signal: "pulled", target: "latch", method: "reset" };
const kEdits: [SceneCapability, string, (editing: Editing) => unknown][] = [
  ["hierarchy", "adding an actor", ({ actions }) => actions.addActor(null)],
  ["hierarchy", "adding a folder", ({ actions }) => actions.addFolder(null)],
  ["hierarchy", "adding an instance", ({ actions }) => actions.addInstance(null)],
  ["hierarchy", "renaming an actor", ({ actions }) => actions.rename("gate", "Door")],
  ["hierarchy", "hiding an actor", ({ actions }) => actions.changeVisibility("gate", false)],
  ["hierarchy", "moving an actor to layers", ({ actions }) => actions.changeLayers("gate", 2)],
  ["hierarchy", "hinting the rendering", ({ actions }) => actions.changeRender("gate", { static: true })],
  ["hierarchy", "locking an actor", ({ actions }) => actions.lock("gate", true)],
  ["hierarchy", "nesting an actor", ({ actions }) => actions.move([{ id: "gate", parentId: "props" }])],
  ["hierarchy", "duplicating the selection", ({ actions }) => actions.duplicateSelection()],
  ["hierarchy", "deleting the selection", ({ actions }) => actions.removeSelection()],
  ["hierarchy", "creating a template", ({ templates }) => templates.create()],
  ["hierarchy", "making a template of an actor", ({ templates }) => templates.createFrom("gate")],
  ["hierarchy", "placing a template", ({ templates }) => templates.place({ id: "crate" })],
  ["hierarchy", "unpacking an instance", ({ templates }) => templates.unpack("crate-1")],
  ["hierarchy", "sharing a template", ({ templates }) => templates.changeExported("crate", true)],
  ["hierarchy", "duplicating a template", ({ templates }) => templates.duplicate("crate")],
  ["hierarchy", "removing a template", ({ templates }) => templates.remove("crate")],
  ["transforms", "moving an actor", ({ writes }) => writes.transform("gate", { position: at(2) })],
  ["components", "adding a component", ({ actions }) => actions.addComponent("gate", "Anchored")],
  ["components", "removing a component", ({ actions }) => actions.removeComponent("latch")],
  ["components", "reordering a component", ({ actions }) => actions.moveComponent("latch", "lever")],
  ["components", "changing a component", ({ writes }) => writes.changeComponent("latch", kChange)],
  ["components", "picking an asset", ({ actions }) => actions.changeComponentAssets("latch", {
    map: { id: "map-2", kind: "voxelmap" }
  })],
  ["components", "binding a component", ({ actions }) => actions.changeComponentBindings("latch", {
    banks: { component: "lever", output: "slice" }
  })],
  ["components", "duplicating the focused component", ({ actions, selection }) => {
    selection.focus(kLatch);
    actions.duplicateSelection();
  }],
  ["components", "deleting the focused component", ({ actions, selection }) => {
    selection.focus(kLatch);
    actions.removeSelection();
  }],
  ["signals", "connecting a signal", ({ actions }) => actions.connect("lever", kSignal)],
  ["signals", "disconnecting a signal", ({ actions }) => actions.disconnect("lever", "wire")],
  ["signals", "editing a connection", ({ actions }) => actions.reconnect("lever", "wire", kSignal)],
  ["instances", "connecting a signal of an instance", ({ actions }) => actions.connect("home/knob", kSignal)],
  ["environment", "linking an environment", ({ actions }) => actions.changeEnvironment({
    id: "night",
    kind: "environment"
  })],
  ["instances", "renaming an actor of an instance", ({ actions }) => actions.rename("home/door", "Exit")],
  ["instances", "reverting an instance", ({ overrides }) => overrides.revertActor("home")],
  ["instances", "applying an instance to its prefab", ({ overrides }) => overrides.applyToSource("home")]
];

function createEditing() {
  const { level, scenes } = houseLevel();
  level.rename("home/door", "Front door");
  level.addFolder({ id: "props", name: "Props" });
  level.addTemplate({ id: "crate", name: "Crate" });
  level.addActor({ id: "crate-1", name: "Crate 1", template: { id: "crate" } });
  level.addActor({
    id: "gate",
    name: "Gate",
    components: [component("lever", "Patched"), component("latch", "Patched")]
  });
  level.connect("lever", { ...kSignal, id: "wire", method: "open" });
  const editing = createSceneEditing(level, {
    scenes,
    picked: { id: "house", kind: "scene" }
  });
  editing.selection.select(["gate"]);

  return editing;
}

describe("scene capabilities", () => {
  for (const [capability, edit, act] of kEdits) {
    test(`refuses ${edit} without "${capability}" and allows it with only that capability`, async() => {
      const editing = createEditing();
      const { access, commands, picks } = editing;

      access.withhold(capability);
      await act(editing);
      assert.deepEqual([commands, picks], [[], []]);

      access.grant(capability);
      await act(editing);
      assert.notEqual(commands.length, 0);
    });
  }

  test("refuses a rename and a move written together when only the hierarchy is granted", () => {
    const { access, commands, writes } = createEditing();
    access.grant("hierarchy");

    assert.strictEqual(writes.apply({
      group: "actors",
      path: "gate",
      entry: {
        name: "Door",
        transform: { position: at(2) }
      }
    }), false);
    assert.deepEqual(commands, []);
  });

  test("transforms any actor but a template, and no locked one in the viewport", () => {
    const { access, document, writes } = createEditing();
    access.grant("transforms", "instances");
    document.addActor({ id: "rock", name: "Rock", parentId: "props" });
    document.lock("props", true);
    const ids = ["gate", "home/door", "rock", "crate"];

    assert.deepEqual(ids.map((id) => writes.canTransform(id)), [true, true, true, false]);
    assert.deepEqual(ids.map((id) => writes.canTransformInViewport(id)), [true, true, false, false]);
    assert.strictEqual(writes.transform("crate", { position: at(1) }), false);
    assert.strictEqual(writes.transform("rock", { position: at(1) }), true);

    access.withhold("transforms");
    assert.strictEqual(writes.canTransformInViewport("gate"), false);
  });

  test("edits a focused component of its own, with \"components\", but not one of an instance", () => {
    const { access, actions, selection } = createEditing();
    selection.focus({ ownerId: "home/door", componentId: "home/knob" });
    assert.strictEqual(actions.canEditSelection(), false);

    selection.focus(kLatch);
    assert.strictEqual(actions.canEditSelection(), true);
    access.withhold("components");
    assert.strictEqual(actions.canEditSelection(), false);
  });

  test("undoes and redoes nothing for a member who may only view the scene", () => {
    const { access, actions, document } = createEditing();
    actions.rename("gate", "Door");
    actions.removeSelection();

    access.viewOnly();
    assert.strictEqual(actions.undo(), false);
    assert.strictEqual(document.tree.has("gate"), false);

    access.grant("hierarchy");
    assert.strictEqual(actions.undo(), true);
    assert.strictEqual(document.tree.has("gate"), true);

    access.viewOnly();
    assert.strictEqual(actions.redo(), false);
    assert.strictEqual(document.tree.has("gate"), true);

    access.grant("hierarchy");
    assert.strictEqual(actions.redo(), true);
    assert.strictEqual(document.tree.has("gate"), false);
  });
});
