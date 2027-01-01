// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { COMPONENT_DATA_MAX_LENGTH } from "#src/index.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  ANCHOR,
  at,
  component,
  CONNECTION,
  folder,
  HOUSE,
  loadedTree,
  moved,
  template
} from "../../helpers/scene.ts";

// CONSTANTS
const kOwnScene = { id: "scene-1", kind: "scene" };
const kOversized = { text: "x".repeat(COMPONENT_DATA_MAX_LENGTH) };
const kScale = { scale: { x: 2, y: 2, z: 2 } };
const kRebased = [{ id: "D", transform: at(1) }];
const kFolderMoved = { action: "node-moved", id: "F", parentId: "A" } as const;
const kLightChanged = { action: "component-changed", id: "light" } as const;
const kLampOverridden = { action: "component-overridden", id: "P", path: "lamp" } as const;
const kConnected = {
  action: "connection-added",
  componentId: "light",
  connection: { ...CONNECTION, id: "c1" }
} as const;

function componentAdded(
  actorId: string,
  id = "c"
) {
  return {
    action: "component-added",
    actorId,
    component: component(id)
  } as const;
}

const kAccepted: Record<string, SceneCommand> = {
  "a subtree under an actor before its child": {
    ...added(actor("N", { parentId: "A" }), actor("M", { parentId: "N" })),
    beforeId: "B"
  },
  "an instance of another scene": added(actor("N", { prefab: HOUSE })),
  "an anchored actor under a parent": added(actor("N", { parentId: "A", anchor: ANCHOR })),
  "a folder under an actor": added(folder("N", { parentId: "A" })),
  "an actor under a folder": added(actor("N", { parentId: "F" })),
  "a template at the root": added(template("N")),
  "an actor in a template": added(actor("N", { parentId: "trunk" })),
  "an instance of a template inside another one": added(actor("N", { parentId: "U", template: { id: "T" } })),
  "a child of a template instance": added(actor("N", { parentId: "I" })),
  "a move to the root before a root actor": { ...moved("B", null), beforeId: "C" },
  "a move of a prefab instance": moved("P", "C"),
  "a move onto an anchor of the new parent": { ...moved("C", "A"), anchor: ANCHOR },
  "a template moved among the roots": { ...moved("U", null), beforeId: "T" },
  "an actor moved inside its template": moved("cone", "T"),
  "a folder move without a transform": kFolderMoved,
  "a folder move rebasing the actors it holds": { ...kFolderMoved, transforms: kRebased },
  "a transform of an actor in a template": { action: "actor-transformed", id: "trunk", transform: kScale },
  "a component on a template instance": componentAdded("I"),
  "a component on a template": componentAdded("T"),
  "a connection between two components": kConnected,
  "a connection to a missing component": {
    ...kConnected,
    connection: { ...kConnected.connection, target: "missing" }
  },
  "an override inside a nested instance": {
    action: "actor-overridden",
    id: "P",
    path: "room/door",
    set: { name: "Front door" }
  },
  "an override on a template instance": {
    action: "actor-overridden",
    id: "I",
    path: "trunk",
    set: { name: "Stem" }
  },
  "sharing a template": { action: "template-exported", id: "U", exported: true }
};

const kRefused: Record<string, SceneCommand> = {
  "a list with no node": added(),
  "a node whose id exists": added(actor("B")),
  "a component id used by the scene": added(actor("N", { components: [component("light")] })),
  "a subtree whose descendant hangs outside it": added(actor("N"), actor("M", { parentId: "C" })),
  "a subtree with a child under its instance": added(
    actor("N", { prefab: HOUSE }),
    actor("M", { parentId: "N" })
  ),
  "a node under a prefab instance": added(folder("N", { parentId: "P" })),
  "a node before a node of another parent": { ...added(actor("N")), beforeId: "B" },
  "an instance of the scene itself": added(actor("N", { prefab: kOwnScene })),
  "an instance of a template of the scene by asset id": added(
    actor("N", { template: { id: "T", scene: kOwnScene } })
  ),
  "an instance of a template inside that template": added(
    actor("N", { parentId: "cone", template: { id: "T" } })
  ),
  "an anchored actor under a folder": added(actor("N", { parentId: "H", anchor: ANCHOR })),
  "a move under its own descendant": moved("A", "B"),
  "a move under an unknown node": moved("C", "missing"),
  "a move under a prefab instance": moved("C", "P"),
  "a move before a node of another parent": { ...moved("C", null), beforeId: "B" },
  "a move onto an anchor at the root": { ...moved("B", null), anchor: ANCHOR },
  "a move onto an anchor under a folder": { ...moved("C", "H"), anchor: ANCHOR },
  "a template moved under an actor": moved("U", "C"),
  "an actor moved into a template": moved("C", "trunk"),
  "an actor moved out of a template": moved("cone", null),
  "an actor move without a transform": { action: "node-moved", id: "C", parentId: "F" },
  "an actor move rebasing other actors": { ...moved("C", "A"), transforms: kRebased },
  "a folder move with a transform": { ...kFolderMoved, transform: at(1) },
  "a folder move onto an anchor": { ...kFolderMoved, anchor: ANCHOR },
  "a folder move rebasing an actor it does not hold": {
    ...kFolderMoved,
    transforms: [{ id: "C", transform: at(1) }]
  },
  "a transform of a folder": { action: "actor-transformed", id: "F", transform: kScale },
  "a transform of a template": { action: "actor-transformed", id: "T", transform: kScale },
  "layers on a folder": { action: "actor-layers-changed", id: "F", layers: 0b10 },
  "sharing an actor": { action: "template-exported", id: "A", exported: true },
  "a removal of a missing node": { action: "node-removed", id: "missing" },
  "a name for a missing node": { action: "node-renamed", id: "missing", name: "N" },
  "a visibility for a missing node": { action: "node-visibility", id: "missing", visible: true },
  "a lock on a missing node": { action: "node-lock-changed", id: "missing", locked: true },
  "hints for a missing node": { action: "node-render-changed", id: "missing", render: {} },
  "a component on a folder": componentAdded("F"),
  "a component on a prefab instance": componentAdded("P"),
  "a component id already used": componentAdded("C", "light"),
  "a component id with a path separator": componentAdded("A", "A/c"),
  "a component before one of another actor": { ...componentAdded("C"), beforeId: "light" },
  "a component with data over the size limit": {
    ...componentAdded("C"),
    component: component("c", kOversized)
  },
  "a component removal naming another actor": { action: "component-removed", actorId: "B", id: "light" },
  "a component move naming another actor": { action: "component-moved", actorId: "B", id: "light" },
  "a component move before itself": {
    action: "component-moved",
    actorId: "A",
    id: "light",
    beforeId: "light"
  },
  "a component change with no field": { ...kLightChanged, data: {} },
  "a component change that sets and unsets one field": {
    ...kLightChanged,
    data: { intensity: 2 },
    unset: ["intensity"]
  },
  "a component change growing data over the size limit": { ...kLightChanged, data: kOversized },
  "a change of a missing component": { ...kLightChanged, id: "missing", data: { intensity: 2 } },
  "assets of a missing component": {
    action: "component-assets-changed",
    id: "missing",
    assets: { map: null }
  },
  "bindings of a missing component": {
    action: "component-bindings-changed",
    id: "missing",
    bindings: { banks: null }
  },
  "a connection from a missing component": { ...kConnected, componentId: "missing" },
  "a connection id already used": {
    ...kConnected,
    componentId: "switch",
    connection: { ...CONNECTION, id: "inner" }
  },
  "a connection id with a path separator": { ...kConnected, connection: { ...CONNECTION, id: "a/b" } },
  "a connection before a missing one": { ...kConnected, beforeId: "inner" },
  "a change of a missing connection": { ...kConnected, action: "connection-changed" },
  "a removal of a missing connection": { action: "connection-removed", componentId: "light", id: "inner" },
  "an override on an actor that is no instance": {
    action: "actor-overridden",
    id: "A",
    path: "door",
    set: { name: "Front door" }
  },
  "an override that touches no field": { ...kLampOverridden, set: { data: {} } },
  "an actor override that sets and unsets one field": {
    action: "actor-overridden",
    id: "P",
    path: "door",
    set: { transform: kScale },
    unset: ["scale"]
  },
  "a component override that sets and unsets one field": {
    ...kLampOverridden,
    set: { assets: { cookie: null } },
    unset: { assets: ["cookie"] }
  },
  "overrides over the size limit": { ...kLampOverridden, set: { data: kOversized } }
};

for (const [verb, commands] of Object.entries({ accepts: kAccepted, refuses: kRefused })) {
  test(`SceneTree ${verb} each command of its table`, () => {
    const tree = loadedTree(undefined, { sceneId: "scene-1" });

    for (const [name, command] of Object.entries(commands)) {
      assert.equal(tree.accepts(command), verb === "accepts", `${verb} ${name}`);
    }
  });
}
