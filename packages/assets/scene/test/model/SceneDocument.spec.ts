// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ComponentChange,
  SceneDocument,
  type SceneCommand
} from "#src/index.ts";
import {
  actor,
  component,
  snapshot,
  template
} from "../helpers/scene.ts";

// CONSTANTS
const kHouse = { id: "house", kind: "scene" };

function recordedDocument() {
  const document = new SceneDocument();
  document.load(snapshot([
    actor("A", { components: [component("lever")] }),
    actor("P", { prefab: kHouse })
  ]));
  const commands: SceneCommand[] = [];
  document.on("change", ({ command }) => commands.push(command));

  return {
    document,
    commands
  };
}

describe("SceneDocument writes", () => {
  const cases: [string, (document: SceneDocument) => boolean, SceneCommand[]][] = [
    ["renames its own actor", (document) => document.rename("A", "Gate"), [
      { action: "node-renamed", id: "A", name: "Gate" }
    ]],
    ["overrides the name of an actor inside an instance", (document) => document.rename(
      "P/door",
      "Front door"
    ), [
      { action: "actor-overridden", id: "P", path: "door", set: { name: "Front door" } }
    ]],
    ["overrides the transform of an actor inside a nested instance", (document) => document.transform(
      "P/room/lamp",
      { position: { x: 1, y: 0, z: 0 } }
    ), [{
      action: "actor-overridden",
      id: "P",
      path: "room/lamp",
      set: { transform: { position: { x: 1, y: 0, z: 0 } } }
    }]],
    ["overrides the data of a component inside an instance", (document) => document.changeComponent(
      "P/knob",
      new ComponentChange({ data: { label: "steel" }, unset: ["color"] })
    ), [{
      action: "component-overridden",
      id: "P",
      path: "knob",
      set: { data: { label: "steel" } },
      unset: { data: ["color"] }
    }]],
    ["writes the data and assets of its own component as two commands", (document) => document.writeComponent(
      "lever",
      { data: { pulled: true }, assets: { sound: null } }
    ), [
      { action: "component-changed", id: "lever", data: { pulled: true } },
      { action: "component-assets-changed", id: "lever", assets: { sound: null } }
    ]]
  ];

  for (const [name, write, expected] of cases) {
    test(name, () => {
      const { document, commands } = recordedDocument();

      assert.equal(write(document), true);
      assert.deepEqual(commands, expected);
    });
  }
});

describe("SceneDocument.writeActor", () => {
  test("writes nothing when one of the fields cannot be written", () => {
    const document = new SceneDocument();
    document.load(snapshot([template("T")]));
    const commands: SceneCommand[] = [];
    document.on("change", ({ command }) => commands.push(command));

    const written = document.writeActor("T", {
      name: "Tree",
      transform: { position: { x: 1, y: 0, z: 0 } }
    });

    assert.equal(written, false);
    assert.deepEqual(commands, []);
    assert.equal(document.tree.node("T")?.name, "T");
  });
});
