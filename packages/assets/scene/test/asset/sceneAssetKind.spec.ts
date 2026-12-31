// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  COMPONENT_DATA_MAX_LENGTH,
  SCENE_FILE,
  sceneAssetKind,
  sceneAssetReferences,
  type SceneTree
} from "#src/index.ts";
import type { SceneNodeJSON } from "#src/model/types.ts";
import {
  actor,
  added,
  ANCHOR,
  at,
  component,
  COOKIE,
  DUSK,
  folder,
  HOUSE,
  LIBRARY,
  sceneFile,
  template
} from "../helpers/scene.ts";

// CONSTANTS
const kKind = sceneAssetKind();
const kScript = { id: "signals", kind: "script" };
const kMap = { id: "map", kind: "voxelmap" };

function loadInto(
  file: unknown
): SceneTree {
  const tree = kKind.create("scene-1");
  kKind.load(tree, new TextEncoder().encode(JSON.stringify(file)));

  return tree;
}

function replay(
  tree: SceneTree,
  ...stored: unknown[]
): void {
  const { commands } = kKind;
  assert.ok(commands?.upcast);
  for (const command of stored) {
    commands.apply(tree, commands.upcast(command) as never);
  }
}

describe("sceneAssetKind", () => {
  test("refuses an invalid file, saying why", () => {
    const held = { parentId: "F", template: { id: "T" } };
    const oversized = component("c", { text: "x".repeat(COMPONENT_DATA_MAX_LENGTH) });
    const cases: [SceneNodeJSON[], RegExp][] = [
      [[actor("B", { parentId: "A" }), actor("A")], /actor: B has no parent A before it/],
      [[actor("A"), actor("A")], /actor: A is listed twice/],
      [[actor("A", { components: [component("c"), component("c")] })], /component: c is listed twice/],
      [[folder("A/B")], /folder: A\/B has a \/ in its id/],
      [[template("T", { components: [component("A/c")] })], /component: A\/c has a \/ in its id/],
      [[actor("A", { components: [oversized] })], /component: c has data over 65536 characters/],
      [[actor("A", { prefab: kMap })], /has a prefab that is not a scene/],
      [[actor("A", { prefab: HOUSE, components: [component("c")] })], /prefab instance with components/],
      [[actor("A", { prefab: HOUSE }), actor("B", { parentId: "A" })], /B is a child of a prefab instance/],
      [[actor("A", { overrides: { actors: { door: { name: "Door" } } } })], /overrides but no prefab/],
      [[actor("A", { anchor: ANCHOR })], /an anchor but no parent/],
      [[folder("F"), actor("A", { parentId: "F", anchor: ANCHOR })], /an anchor but a folder parent/],
      [[actor("A", { prefab: HOUSE, template: { id: "T" } })], /both a prefab and a template/],
      [[actor("A", { template: { id: "T", scene: DUSK } })], /template whose scene is not a scene/],
      [
        [template("T"), folder("F", { parentId: "T" }), actor("A", held)],
        /A is an instance of the template that holds it/
      ]
    ];

    for (const [nodes, message] of cases) {
      assert.throws(() => loadInto(sceneFile(nodes)), { name: "InvalidAssetFileError", message });
    }
    assert.throws(() => loadInto({ ...sceneFile([]), version: 4 }), { name: "InvalidAssetFileError" });
    assert.throws(
      () => kKind.load(kKind.create("scene-1"), new TextEncoder().encode("{")),
      { name: "InvalidAssetFileError", message: /not JSON/ }
    );
  });

  test("serializes every node it loads, with the data of unknown component types", async() => {
    const unknown = {
      id: "c",
      type: "Particles",
      data: { rate: 4, curve: [1, { at: null }] },
      assets: { sprite: COOKIE }
    };
    const file = sceneFile();
    file.nodes.push(actor("N", { components: [unknown] }));

    assert.deepEqual(SCENE_FILE.decode(await kKind.serialize(loadInto(file))), file);
  });

  test("creates an empty scene that refuses an instance of itself, and clears one", async() => {
    const tree = kKind.create("scene-1");

    assert.deepEqual(SCENE_FILE.decode(await kKind.serialize(tree)), sceneFile([]));
    assert.equal(tree.accepts(added(actor("N", { prefab: { id: "scene-1", kind: "scene" } }))), false);
    assert.equal(tree.accepts(added(actor("N", { prefab: HOUSE }))), true);

    tree.load(sceneFile(undefined, DUSK));
    kKind.clear(tree);
    assert.deepEqual(tree.toJSON(), { environment: null, nodes: [] });
    assert.equal(tree.componentOwner("light"), undefined);
  });

  test("lists each asset it references once, and rebinds them", () => {
    const tree = loadInto(sceneFile([
      actor("A", {
        components: [
          component("c1", {}, { map: kMap, normal: null }),
          {
            ...component("c2", {}, { map: kMap, texture: { id: "stone", kind: "pixelart" } }),
            connections: [
              { id: "n1", signal: "pulled", emit: { script: kScript, name: "on" } },
              { id: "n2", signal: "pulled", target: "c1", method: "show" }
            ]
          }
        ]
      }),
      template("T", { components: [component("c3", {}, { map: { id: "map-b", kind: "voxelmap" } })] }),
      actor("P", {
        prefab: HOUSE,
        overrides: {
          components: {
            "room/lamp": { assets: { cookie: COOKIE, glow: null } },
            knob: {
              data: { on: true },
              connections: {
                c1: {
                  on: { script: { id: "alarms", kind: "script" }, name: "off" },
                  actor: "P",
                  action: "show"
                },
                c2: null
              }
            }
          }
        }
      }),
      actor("Q", { prefab: HOUSE, overrides: { actors: { door: { name: "Door" } } } }),
      actor("R", { template: { id: "rock", scene: LIBRARY } })
    ], DUSK));
    function references(): string[] {
      return sceneAssetReferences(tree).map(({ id, kind }) => `${kind}:${id}`);
    }

    assert.deepEqual(kKind.dependencies?.(tree), sceneAssetReferences(tree));
    assert.deepEqual(references(), [
      "environment:dusk", "voxelmap:map", "pixelart:stone", "script:signals", "voxelmap:map-b",
      "scene:house", "pixelart:texture-1", "script:alarms", "scene:library"
    ]);

    kKind.rebind?.(tree, new Map(
      ["dusk", "map", "map-b", "house", "texture-1", "library", "signals", "alarms"]
        .map((id) => [id, `${id}-2`])
    ));

    assert.deepEqual(references(), [
      "environment:dusk-2", "voxelmap:map-2", "pixelart:stone", "script:signals-2",
      "voxelmap:map-b-2",
      "scene:house-2", "pixelart:texture-1-2", "script:alarms-2", "scene:library-2"
    ]);
    assert.deepEqual(tree.actor("Q")?.overrides, { actors: { door: { name: "Door" } } });
    assert.equal(tree.actor("R")?.template?.id, "rock");
    assert.equal(tree.component("c1")?.assets.normal, null);
  });

  test("replays the stored commands of earlier scenes", () => {
    const tree = loadInto(sceneFile([actor("A")], DUSK));

    replay(
      tree,
      { action: "actor-added", actors: [actor("B", { parentId: "A" })] },
      { action: "actor-renamed", id: "B", name: "Bee" },
      { action: "actor-moved", id: "B", parentId: null, transform: at(0) },
      { action: "actor-visibility", id: "A", visible: false }
    );
    assert.deepEqual(tree.toJSON(), {
      environment: DUSK,
      nodes: [actor("A", { visible: false }), actor("B", { name: "Bee" })]
    });

    replay(
      tree,
      { action: "actor-removed", id: "A" },
      { action: "environment-changed", environment: { fog: { kind: "none" } } }
    );
    assert.deepEqual(tree.toJSON(), { environment: null, nodes: [actor("B", { name: "Bee" })] });

    replay(tree, { action: "environment-changed", environment: DUSK });
    assert.deepEqual(tree.environment, DUSK);
    assert.equal(kKind.commands?.upcast?.("junk"), "junk");
  });

  test("builds the full scene file a game reads, without its folders", async() => {
    const stored = {
      version: 2,
      nodes: [
        { kind: "folder", id: "F", name: "F", parentId: null },
        { id: "A", name: "A", parentId: "F", components: [] },
        { kind: "folder", id: "G", name: "G", parentId: "A", visible: false },
        { id: "B", name: "B", parentId: "G", components: [] }
      ]
    };
    async function build(tree: SceneTree): Promise<any> {
      const built = await kKind.build?.build(tree, new Uint8Array());

      return JSON.parse(new TextDecoder().decode(built));
    }

    assert.deepEqual(await build(loadInto(stored)), {
      version: 1,
      environment: null,
      actors: [actor("A"), actor("B", { parentId: "A" })]
    });

    const { environment, templates } = await build(loadInto(sceneFile(undefined, DUSK)));
    assert.deepEqual([environment, templates.map(({ id }: SceneNodeJSON) => id)], [DUSK, ["T", "U"]]);
  });
});
