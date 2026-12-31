// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SceneDocument,
  sceneCommandTarget
} from "#src/index.ts";
import { SceneFootprint } from "#src/model/command/SceneFootprint.ts";
import { sceneWriteKeys } from "#src/model/command/sceneCommands.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  at,
  bind,
  component,
  CONNECTION,
  DUSK,
  loadedTree,
  moved,
  sceneFile
} from "../../helpers/scene.ts";

// CONSTANTS
const kStructural = new Set([
  "node-added",
  "node-removed",
  "node-moved",
  "component-added",
  "component-removed",
  "component-moved"
]);
const kLightKeys = [
  "component:light:intensity",
  "component:light:color",
  "component-asset:light:cookie"
];

function conflictKeys(
  footprint: SceneFootprint
): string[] {
  return footprint.conflictRefs().map(({ key }) => key);
}

function transformKeys(
  id: string
): string[] {
  return ["position", "rotation", "scale"].map((field) => `transform:${id}:${field}`);
}

function actorKeys(
  id: string
): string[] {
  return [
    `name:${id}`,
    `visible:${id}`,
    `layers:${id}`,
    `parent:${id}`,
    ...transformKeys(id),
    `components:${id}`,
    `lock:${id}`
  ];
}

describe("SceneFootprint", () => {
  test("keys each command by the values it writes, and names the node or component it targets", () => {
    const tree = loadedTree();
    const cases: [SceneCommand, keys: string[], target: [string | null, string | null] | null][] = [
      [added(actor("N")), [], ["N", null]],
      [{ action: "node-removed", id: "A" }, actorKeys("A"), ["A", null]],
      [moved("A", "C"), ["parent:A", ...transformKeys("A")], ["A", null]],
      [
        { action: "node-moved", id: "F", parentId: "A", transforms: [{ id: "D", transform: at(1) }] },
        ["parent:F", ...transformKeys("D")],
        ["F", null]
      ],
      [{ action: "node-renamed", id: "A", name: "X" }, ["name:A"], ["A", null]],
      [{ action: "node-visibility", id: "A", visible: false }, ["visible:A"], ["A", null]],
      [{ action: "actor-layers-changed", id: "A", layers: 0b10 }, ["layers:A"], ["A", null]],
      [{ action: "node-lock-changed", id: "A", locked: true }, ["lock:A"], ["A", null]],
      [{ action: "node-render-changed", id: "A", render: {} }, ["render:A"], ["A", null]],
      [{ action: "template-exported", id: "T", exported: true }, ["exported:T"], ["T", null]],
      [
        { action: "actor-transformed", id: "A", transform: { scale: { x: 2, y: 2, z: 2 } } },
        ["transform:A:scale"],
        ["A", null]
      ],
      [{ action: "component-added", actorId: "A", component: component("c") }, ["components:A"], ["A", "c"]],
      [{ action: "component-removed", actorId: "A", id: "light" }, ["components:A"], ["A", "light"]],
      [{ action: "component-moved", actorId: "A", id: "light" }, ["components:A"], ["A", "light"]],
      [
        { action: "component-changed", id: "light", data: { color: "#000000" }, unset: ["range"] },
        ["component:light:color", "component:light:range"],
        ["A", "light"]
      ],
      [
        { action: "component-assets-changed", id: "missing", assets: { map: null } },
        ["component-asset:missing:map"],
        [null, "missing"]
      ],
      [
        { action: "component-bindings-changed", id: "light", bindings: { banks: bind("mesh") } },
        ["component-binding:light:banks"],
        ["A", "light"]
      ],
      [
        { action: "connection-added", componentId: "light", connection: { ...CONNECTION, id: "c1" } },
        ["connection:light:c1"],
        ["A", "light"]
      ],
      [
        { action: "connection-changed", componentId: "switch", connection: { ...CONNECTION, id: "inner" } },
        ["connection:switch:inner"],
        ["E", "switch"]
      ],
      [
        { action: "connection-removed", componentId: "switch", id: "inner" },
        ["connection:switch:inner"],
        ["E", "switch"]
      ],
      [
        { action: "actor-overridden", id: "P", path: "door", set: { name: "Door" }, unset: ["scale"] },
        ["override:P:actors:door:name", "override:P:actors:door:scale"],
        ["P/door", null]
      ],
      [
        { action: "component-overridden", id: "P", path: "pool", set: { data: { depth: 1 } } },
        ["override:P:components:pool:data.depth"],
        ["P", "P/pool"]
      ],
      [{ action: "environment-changed", environment: DUSK }, ["environment"], null]
    ];

    for (const [command, keys, target] of cases) {
      const { nodeId, componentId } = sceneCommandTarget(tree, command) ?? {};

      assert.deepEqual(conflictKeys(SceneFootprint.unknown(command)), keys, command.action);
      assert.deepEqual(sceneWriteKeys(command), kStructural.has(command.action) ? null : keys);
      assert.deepEqual([nodeId, componentId], target ?? [undefined, undefined], command.action);
    }
  });

  test("keys a removal by every value it erases", () => {
    const tree = loadedTree();
    function removalKeys(command: SceneCommand): string[] {
      return conflictKeys(SceneFootprint.capture(tree, command));
    }

    assert.deepEqual(removalKeys({ action: "component-removed", actorId: "A", id: "light" }), [
      "components:A",
      ...kLightKeys
    ]);
    assert.deepEqual(removalKeys({ action: "node-removed", id: "A" }), [
      ...actorKeys("A"),
      ...kLightKeys,
      ...actorKeys("B"),
      "name:H",
      "visible:H",
      "parent:H",
      "lock:H",
      ...actorKeys("E"),
      ...["banks", "foam", "shore", "none", "near", "inner", "far", "whole"].map(
        (name) => `component-binding:switch:${name}`
      ),
      "connection:switch:inner",
      "connection:switch:outer",
      ...actorKeys("P"),
      "override:P:actors:door:name",
      "override:P:components:pool:data.depth",
      "override:P:components:pool:bindings.banks"
    ]);
  });

  test("names the templates a change edits, adds to or removes", () => {
    const document = new SceneDocument();
    document.load(sceneFile());
    const templateIds: string[][] = [];
    document.on("change", ({ image }) => templateIds.push([...image.footprint.templateIds(document.tree)]));

    document.rename("cone", "Tip");
    document.addActor({ name: "Leaf", parentId: "trunk" });
    document.remove("U");
    document.rename("A", "B");

    assert.deepEqual(templateIds, [["T"], ["T"], ["U"], []]);
  });
});
