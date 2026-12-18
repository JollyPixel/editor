// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ComponentChange,
  OverrideChange,
  SceneDocument,
  SceneTransform,
  type SceneImage
} from "#src/index.ts";
import { component } from "../helpers/scene.ts";
import {
  HISTORY_SCOPE,
  historyScene
} from "../helpers/sceneHistory.ts";

describe("scene history", () => {
  const edits: [string, (document: SceneDocument) => unknown][] = [
    ["adding an actor", (document) => document.addActor({
      id: "D",
      name: "D",
      parentId: "A",
      beforeId: "B",
      components: [component("d1")]
    })],
    ["removing an actor with children", (document) => document.remove("A")],
    ["moving an actor", (document) => document.move("C", { parentId: "A" }, {
      transform: SceneTransform.create({ position: { x: 1, y: 2, z: 3 } }),
      beforeId: "B"
    })],
    ["moving an actor onto an anchor", (document) => document.move("C", {
      parentId: "A",
      anchor: { component: "mesh", key: "object:spawn" }
    }, {
      transform: SceneTransform.create()
    })],
    ["renaming an actor", (document) => document.rename("B", "Bee")],
    ["hiding an actor", (document) => document.changeVisibility("B", false)],
    ["putting an actor on other layers", (document) => document.changeLayers("B", 0b1010)],
    ["transforming an actor", (document) => document.transform("C", {
      rotation: { x: 0, y: 90, z: 0 }
    })],
    ["adding a component", (document) => document.addComponent("B", {
      id: "c2",
      type: "Mesh"
    })],
    ["removing a component", (document) => document.removeComponent("light")],
    ["reordering a component", (document) => document.moveComponent("mesh", "light")],
    ["changing and unsetting component fields", (document) => document.changeComponent(
      "light",
      new ComponentChange({
        data: { intensity: 3, range: 5 },
        unset: ["color"]
      })
    )],
    ["filling an asset slot", (document) => document.changeComponentAssets("light", {
      cookie: { id: "texture-1", kind: "pixelart" }
    })],
    ["binding a component", (document) => document.changeComponentBindings("light", {
      banks: { component: "mesh", output: "slice" }
    })],
    ["overriding a binding", (document) => document.override(
      OverrideChange.component({
        id: "P",
        path: "water",
        set: { bindings: { banks: { component: "mesh", output: "slice" } } }
      })
    )],
    ["connecting a signal", (document) => document.connect("light", {
      signal: "toggled",
      target: "mesh",
      method: "show",
      once: true
    })],
    ["changing the environment", (document) => document.changeEnvironment({
      id: "dusk",
      kind: "environment"
    })],
    ["overriding and unsetting fields of an inner actor", (document) => document.override(
      OverrideChange.actor({
        id: "P",
        path: "door",
        set: { transform: { position: { x: 1, y: 0, z: 0 } } },
        unset: ["name"]
      })
    )],
    ["overriding a component inside a nested instance", (document) => document.override(
      OverrideChange.component({
        id: "P",
        path: "room/lamp",
        set: {
          data: { intensity: 2 },
          assets: { cookie: { id: "texture-1", kind: "pixelart" } }
        }
      })
    )],
    ["removing a prefab instance with overrides", (document) => document.remove("P")],
    ["adding a folder", (document) => document.addFolder({ id: "N", name: "N", parentId: "A" })],
    ["moving a folder with its actors", (document) => document.moveFolder("F", "A")],
    ["moving a folder and rebasing its actors", (document) => document.moveFolder("F", "A", {
      transforms: [{
        id: "G",
        transform: SceneTransform.create({ position: { x: 4, y: 0, z: 0 } })
      }]
    })],
    ["hiding a folder", (document) => document.changeVisibility("F", false)],
    ["removing a folder with its actors", (document) => document.remove("F")]
  ];

  for (const [name, edit] of edits) {
    test(`undo and redo of ${name} restore each side`, () => {
      const { document, history } = historyScene();
      const before = document.tree.toJSON();

      history.record(HISTORY_SCOPE, null, () => assert.ok(edit(document)));
      const after = document.tree.toJSON();

      assert.ok(history.undo(HISTORY_SCOPE));
      assert.deepEqual(document.tree.toJSON(), before);
      assert.ok(history.redo(HISTORY_SCOPE));
      assert.deepEqual(document.tree.toJSON(), after);
    });
  }

  test("undo of a disconnect puts the connection back in its place, even with its target removed", () => {
    const { document, history } = historyScene();
    document.connect("light", { id: "c1", signal: "toggled", target: "mesh", method: "show" });
    document.connect("light", { id: "c2", signal: "toggled", target: "mesh", method: "hide" });
    document.removeComponent("mesh");
    const before = document.tree.toJSON();

    history.record(HISTORY_SCOPE, null, () => assert.ok(document.disconnect("light", "c1")));

    assert.ok(history.undo(HISTORY_SCOPE));
    assert.deepEqual(document.tree.toJSON(), before);
  });

  test("rewinds pending edits to the actors they found", () => {
    const { document } = historyScene();
    const before = document.tree.toJSON();
    const images: SceneImage[] = [];
    document.on("change", (change) => images.push(change.image));

    assert.ok(document.rename("B", "Bee"));
    assert.ok(document.transform("B", { position: { x: 1, y: 2, z: 3 } }));
    document.revert(images);

    assert.deepEqual(document.tree.toJSON(), before);
  });

  test("undo of a move off an anchor puts the actor back on it", () => {
    const { document, history } = historyScene();
    const anchor = { component: "mesh", key: "object:spawn" };
    document.move("B", { parentId: "A", anchor }, { transform: SceneTransform.create() });

    history.record(HISTORY_SCOPE, null, () => document.move("B", { parentId: "A" }, {
      transform: SceneTransform.create()
    }));
    assert.ok(history.undo(HISTORY_SCOPE));

    assert.deepEqual(document.tree.actor("B")?.anchor, anchor);
  });

  const creations: [string, ((document: SceneDocument) => unknown)[]][] = [
    ["an added actor", [
      (document) => document.addActor({
        id: "D",
        name: "D",
        components: [component("d1", { intensity: 1 })]
      }),
      (document) => document.rename("D", "Dee"),
      (document) => document.changeComponent("d1", new ComponentChange({
        data: { intensity: 4 }
      }))
    ]],
    ["an added component", [
      (document) => document.addComponent("B", {
        id: "c2",
        type: "Light",
        data: { intensity: 1 }
      }),
      (document) => document.changeComponent("c2", new ComponentChange({
        data: { intensity: 4 }
      }))
    ]]
  ];

  for (const [name, steps] of creations) {
    test(`redoes edits of ${name} after redoing its creation`, () => {
      const { document, history } = historyScene();
      for (const step of steps) {
        history.record(HISTORY_SCOPE, null, () => assert.ok(step(document)));
      }
      const after = document.tree.toJSON();

      for (const _ of steps) {
        assert.ok(history.undo(HISTORY_SCOPE));
      }
      for (const _ of steps) {
        assert.ok(history.redo(HISTORY_SCOPE));
      }

      assert.deepEqual(document.tree.toJSON(), after);
    });
  }
});
