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
  overrideEntries,
  type SceneChange,
  type SceneDocument
} from "#src/index.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  added,
  ANCHOR,
  at,
  bind,
  component,
  CONNECTION,
  COOKIE,
  DUSK,
  folder,
  HISTORY_SCOPE,
  historyScene,
  HOUSE,
  LIBRARY,
  moved,
  template
} from "../helpers/scene.ts";

// CONSTANTS
const kPosition = { position: { x: 1, y: 0, z: 0 } };
const kRebased = [{ id: "D", transform: at(4) }];
const kRock = { id: "rock", scene: LIBRARY };
const kLight = { id: "light" };
const kDoor = { action: "actor-overridden", id: "P", path: "door" } as const;
const kPool = { action: "component-overridden", id: "P", path: "pool" } as const;

type Edit = (document: SceneDocument) => unknown;

const kEdits: [labels: string, edit: Edit, commands: SceneCommand[]][] = [
  ["Add actor", (document) => document.addActor({
    id: "N",
    name: "N",
    parentId: "A",
    beforeId: "B",
    components: [component("n1")]
  }), [{ ...added(actor("N", { parentId: "A", components: [component("n1")] })), beforeId: "B" }]],
  ["Add actor", (document) => document.addActor({
    id: "N",
    name: "N",
    parentId: "A",
    visible: false,
    transform: kPosition,
    template: kRock,
    anchor: ANCHOR
  }), [added(actor("N", {
    parentId: "A",
    visible: false,
    transform: at(1),
    template: kRock,
    anchor: ANCHOR
  }))]],
  [
    "Add actor",
    (document) => document.addActor({ id: "N", name: "N", prefab: HOUSE }),
    [added(actor("N", { prefab: HOUSE }))]
  ],
  [
    "Add actor",
    (document) => document.addTemplate({ id: "N", name: "N", components: [component("n1")] }),
    [added(template("N", { components: [component("n1")] }))]
  ],
  [
    "Add folder",
    (document) => document.addFolder({ id: "N", name: "N", parentId: "A", beforeId: "B" }),
    [{ ...added(folder("N", { parentId: "A" })), beforeId: "B" }]
  ],
  ["Remove actor", (document) => document.remove("A"), [{ action: "node-removed", id: "A" }]],
  ["Remove folder", (document) => document.remove("F"), [{ action: "node-removed", id: "F" }]],
  [
    "Move actor",
    (document) => document.move("C", { parentId: "A", anchor: ANCHOR }, {
      transform: at(1),
      beforeId: "B"
    }),
    [{ ...moved("C", "A"), transform: at(1), anchor: ANCHOR, beforeId: "B" }]
  ],
  [
    "Move actor",
    (document) => document.move("P", { parentId: "C" }, { transform: at(0) }),
    [moved("P", "C")]
  ],
  [
    "Move folder",
    (document) => document.moveFolder("F", "A"),
    [{ action: "node-moved", id: "F", parentId: "A" }]
  ],
  [
    "Move folder",
    (document) => document.moveFolder("F", "A", { beforeId: "B", transforms: kRebased }),
    [{
      action: "node-moved",
      id: "F",
      parentId: "A",
      beforeId: "B",
      transforms: kRebased
    }]
  ],
  ["Rename folder", (document) => document.rename("F", "Props"), [
    { action: "node-renamed", id: "F", name: "Props" }
  ]],
  ["Change folder visibility", (document) => document.changeVisibility("G", true), [
    { action: "node-visibility", id: "G", visible: true }
  ]],
  ["Rename actor, Change visibility, Change layers, Transform actor", (document) => document.writeActor("C", {
    name: "Gate",
    visible: false,
    layers: 1,
    transform: kPosition
  }), [
    { action: "node-renamed", id: "C", name: "Gate" },
    { action: "node-visibility", id: "C", visible: false },
    { action: "actor-layers-changed", id: "C", layers: 1 },
    { action: "actor-transformed", id: "C", transform: kPosition }
  ]],
  ["Stop sharing template, Share template", (document) => {
    document.changeExported("T", false);

    return document.changeExported("U", true);
  }, [
    { action: "template-exported", id: "T", exported: false },
    { action: "template-exported", id: "U", exported: true }
  ]],
  ["Change render hints", (document) => document.changeRender("F", { static: true }), [
    { action: "node-render-changed", id: "F", render: { static: true } }
  ]],
  ["Unlock folder, Lock actor", (document) => document.lock("F", false) && document.lock("A", true), [
    { action: "node-lock-changed", id: "F", locked: false },
    { action: "node-lock-changed", id: "A", locked: true }
  ]],
  ["Add component", (document) => document.addComponent("A", {
    id: "n1",
    type: "Light",
    bindings: { banks: bind("mesh") },
    beforeId: "light"
  }), [{
    action: "component-added",
    actorId: "A",
    component: { ...component("n1"), bindings: { banks: bind("mesh") } },
    beforeId: "light"
  }]],
  ["Remove component", (document) => document.removeComponent("light"), [
    { action: "component-removed", actorId: "A", id: "light" }
  ]],
  ["Reorder components", (document) => document.moveComponent("mesh", "light"), [
    { action: "component-moved", actorId: "A", id: "mesh", beforeId: "light" }
  ]],
  [
    "Edit component",
    (document) => document.changeComponent("light", new ComponentChange({
      data: { intensity: 3, range: 5 },
      unset: ["color"]
    })),
    [{ action: "component-changed", ...kLight, data: { intensity: 3, range: 5 }, unset: ["color"] }]
  ],
  [
    "Edit component, Change component asset, Change component binding",
    (document) => document.writeComponent("light", {
      data: { intensity: 2 },
      assets: { cookie: COOKIE },
      bindings: { banks: bind("mesh") }
    }),
    [
      { action: "component-changed", ...kLight, data: { intensity: 2 } },
      { action: "component-assets-changed", ...kLight, assets: { cookie: COOKIE } },
      { action: "component-bindings-changed", ...kLight, bindings: { banks: bind("mesh") } }
    ]
  ],
  ["Connect signal", (document) => document.connect("light", { ...CONNECTION, id: "c1", once: true }), [
    { action: "connection-added", componentId: "light", connection: { ...CONNECTION, id: "c1", once: true } }
  ]],
  ["Edit connection", (document) => document.reconnect("switch", "inner", CONNECTION), [
    { action: "connection-changed", componentId: "switch", connection: { ...CONNECTION, id: "inner" } }
  ]],
  ["Disconnect signal", (document) => document.disconnect("switch", "inner"), [
    { action: "connection-removed", componentId: "switch", id: "inner" }
  ]],
  ["Edit environment", (document) => document.changeEnvironment(DUSK), [
    { action: "environment-changed", environment: DUSK }
  ]],
  ["Override actor", (document) => document.changeLayers("P/door", 0b10), [
    { ...kDoor, set: { layers: 0b10 } }
  ]],
  ["Override actor", (document) => document.transform("P/room/lamp", kPosition), [
    { ...kDoor, path: "room/lamp", set: { transform: kPosition } }
  ]],
  ["Override actor", (document) => document.override(OverrideChange.actor({
    id: "P",
    path: "door",
    set: { transform: kPosition },
    unset: ["name"]
  })), [{ ...kDoor, set: { transform: kPosition }, unset: ["name"] }]],
  ["Override component", (document) => document.changeComponent("P/pool", new ComponentChange({
    data: { label: "steel" },
    unset: ["depth"]
  })), [{ ...kPool, set: { data: { label: "steel" } }, unset: { data: ["depth"] } }]],
  [
    "Override component",
    (document) => document.changeComponentAssets("P/pool", { cookie: COOKIE }) &&
      document.changeComponentBindings("P/pool", { foam: bind("mesh") }),
    [
      { ...kPool, set: { assets: { cookie: COOKIE } } },
      { ...kPool, set: { bindings: { foam: bind("mesh") } } }
    ]
  ]
];

function openScene() {
  const { document, history } = historyScene();
  const changes: SceneChange[] = [];
  document.on("change", (change) => changes.push(change));

  return { document, history, changes };
}

describe("SceneDocument", () => {
  for (const [index, [labels, edit, commands]] of kEdits.entries()) {
    test(`commits, undoes and redoes edit ${index}: ${labels}`, () => {
      const { document, history, changes } = openScene();
      const before = document.tree.toJSON();

      history.record(HISTORY_SCOPE, null, () => assert.ok(edit(document)));
      const after = document.tree.toJSON();
      const committed = changes.map(({ command }) => command);
      const written = new Set(changes.map(({ image }) => image.footprint.label()));

      assert.deepEqual(committed, commands);
      assert.equal([...written].join(", "), labels);
      assert.ok(history.undo(HISTORY_SCOPE));
      assert.deepEqual(document.tree.toJSON(), before);
      assert.ok(history.redo(HISTORY_SCOPE));
      assert.deepEqual(document.tree.toJSON(), after);
    });
  }

  test("commits nothing when one of the writes is refused or nothing is written", () => {
    const { document, changes } = openScene();

    assert.equal(document.writeActor("T", { name: "Tree", transform: kPosition }), false);
    assert.equal(document.writeActor("A", {}), false);
    assert.equal(document.removeComponent("missing"), false);
    assert.equal(document.moveComponent("missing"), false);
    assert.equal(document.addActor({ name: "N", parentId: "missing" }), null);

    assert.deepEqual(changes, []);
  });

  test("lists the overrides of an instance, clears them, and writes them on another node", () => {
    const { document, changes } = openScene();
    const instance = document.tree.actor("P");
    assert.ok(instance);
    const entries = overrideEntries(instance.overrides);
    const cleared: SceneCommand[] = [
      { ...kDoor, unset: ["name"] },
      { ...kPool, unset: { data: ["depth"], bindings: ["banks"] } }
    ];

    assert.deepEqual(entries, [
      { group: "actors", path: "door", entry: { name: "Old door" } },
      { group: "components", path: "pool", entry: { data: { depth: 2 }, bindings: { banks: bind("mesh") } } }
    ]);
    assert.deepEqual(OverrideChange.clearAll(instance).map((change) => change.toCommand()), cleared);
    assert.deepEqual(OverrideChange.clear(instance, "components", "pool")?.toCommand(), cleared[1]);
    assert.equal(OverrideChange.clear(instance, "actors", "pool"), null);

    document.applyOverrideEntry({ ...entries[0], path: "B" });
    document.applyOverrideEntry({ ...entries[1], path: "light" });
    assert.deepEqual(changes.map(({ command }) => command), [
      { action: "node-renamed", id: "B", name: "Old door" },
      { action: "component-changed", ...kLight, data: { depth: 2 } },
      { action: "component-bindings-changed", ...kLight, bindings: { banks: bind("mesh") } }
    ]);
  });
});
