// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  COMPONENT_DATA_MAX_LENGTH,
  SCENE_FILE,
  sceneAssetKind,
  sceneAssetReferences,
  SceneTree,
  SceneTransform
} from "#src/index.ts";
import {
  actor,
  component,
  sceneFile
} from "../helpers/scene.ts";

// CONSTANTS
const kMap = { id: "map-1", kind: "voxelmap" };
const kTexture = { id: "texture-1", kind: "pixelart" };
const kScene = { id: "scene-2", kind: "scene" };
const kCookie = { id: "texture-2", kind: "pixelart" };
const kDusk = { id: "dusk-1", kind: "environment" } as const;

function encodeJSON(
  value: unknown
): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value));
}

function loadInto(
  content: Uint8Array
): SceneTree {
  const state = new SceneTree();
  sceneAssetKind().load(state, content);

  return state;
}

describe("scene kind load", () => {
  const cases: [string, Uint8Array][] = [
    ["content that is not JSON", new TextEncoder().encode("{")],
    ["an unknown file version", encodeJSON({ ...sceneFile([]), version: 4 })],
    ["an actor listed before its parent", encodeJSON(sceneFile([
      actor("child", { parentId: "parent" }),
      actor("parent")
    ]))],
    ["an actor id listed twice", encodeJSON(sceneFile([actor("A"), actor("A")]))],
    ["a component id listed twice", encodeJSON(sceneFile([
      actor("A", { components: [component("c")] }),
      actor("B", { components: [component("c")] })
    ]))],
    ["a prefab that is not a scene", encodeJSON(sceneFile([actor("A", { prefab: kMap })]))],
    ["a child under a prefab instance", encodeJSON(sceneFile([
      actor("A", { prefab: kScene }),
      actor("B", { parentId: "A" })
    ]))],
    ["overrides on an actor that is no instance", encodeJSON(sceneFile([
      actor("A", { overrides: { actors: { door: { name: "Door" } } } })
    ]))],
    ["an actor id with a path separator", encodeJSON(sceneFile([actor("A/B")]))],
    ["a component id with a path separator", encodeJSON(sceneFile([
      actor("A", { components: [component("A/c")] })
    ]))],
    ["component data over the size limit", encodeJSON(sceneFile([
      actor("A", {
        components: [component("c", { text: "x".repeat(COMPONENT_DATA_MAX_LENGTH) })]
      })
    ]))]
  ];

  for (const [name, content] of cases) {
    test(`refuses ${name} as an invalid asset file`, () => {
      assert.throws(() => loadInto(content), InvalidAssetFileError);
    });
  }

  test("keeps the data of a component type it does not know", async() => {
    const unknown = {
      id: "c",
      type: "Particles",
      data: { rate: 4, curve: [1, { at: null }] },
      assets: { sprite: kTexture }
    };
    const file = sceneFile([actor("A", { components: [unknown] })]);
    const state = loadInto(encodeJSON(file));

    const serialized = await sceneAssetKind().serialize(state);

    assert.deepEqual(SCENE_FILE.decode(serialized), file);
  });
});

describe("scene kind assets", () => {
  function referencingState(): SceneTree {
    return loadInto(encodeJSON(sceneFile([
      actor("A", {
        components: [
          component("c1", {}, { map: kMap, normal: null }),
          component("c2", {}, { map: kMap, texture: kTexture })
        ]
      }),
      actor("P", {
        prefab: kScene,
        overrides: { components: { "room/lamp": { assets: { cookie: kCookie, glow: null } } } }
      })
    ], kDusk)));
  }

  test("lists its environment and each slot and prefab reference once as a dependency", () => {
    assert.deepEqual(
      sceneAssetKind().dependencies?.(referencingState()),
      [kDusk, kMap, kTexture, kScene, kCookie]
    );
  });

  test("rebinds referenced asset ids", () => {
    const state = referencingState();
    sceneAssetKind().rebind?.(state, new Map([
      ["dusk-1", "dusk-2"],
      ["map-1", "map-2"],
      ["scene-2", "scene-3"],
      ["texture-2", "texture-3"]
    ]));

    assert.deepEqual(sceneAssetReferences(state), [
      { id: "dusk-2", kind: "environment" },
      { id: "map-2", kind: "voxelmap" },
      kTexture,
      { id: "scene-3", kind: "scene" },
      { id: "texture-3", kind: "pixelart" }
    ]);
  });
});

describe("scene kind commands", () => {
  test("replays a stored inline environment change as the default environment", () => {
    const state = loadInto(encodeJSON(sceneFile([], kDusk)));
    const { commands } = sceneAssetKind();
    assert.ok(commands?.upcast);
    const stored = commands.upcast({
      action: "environment-changed",
      environment: { fog: { kind: "none" } }
    });

    commands.apply(state, stored as never);

    assert.equal(state.toJSON().environment, null);
  });

  test("replays the stored actor commands of earlier scenes as node commands", () => {
    const state = loadInto(encodeJSON(sceneFile([actor("A")])));
    const { commands } = sceneAssetKind();
    assert.ok(commands?.upcast);
    const stored = [
      { action: "actor-added", actors: [actor("B", { parentId: "A" })] },
      { action: "actor-renamed", id: "B", name: "Bee" },
      { action: "actor-moved", id: "B", parentId: null, transform: SceneTransform.create() },
      { action: "actor-visibility", id: "A", visible: false },
      { action: "actor-removed", id: "A" }
    ];

    for (const command of stored) {
      commands.apply(state, commands.upcast(command) as never);
    }

    assert.deepEqual(state.toJSON().nodes, [actor("B", { name: "Bee" })]);
  });
});

describe("scene kind build", () => {
  test("expands the compact file into the scene file a game reads, without its folders", async() => {
    const { environment } = sceneFile([]);
    const stored = encodeJSON({
      version: 2,
      environment,
      nodes: [
        { kind: "folder", id: "F", name: "F", parentId: null },
        { id: "A", name: "A", parentId: "F", components: [] },
        { kind: "folder", id: "G", name: "G", parentId: "A", visible: false },
        { id: "B", name: "B", parentId: "G", components: [] }
      ]
    });
    const handler = sceneAssetKind();

    assert.ok(handler.build);
    const built = await handler.build.build(loadInto(stored), stored);

    assert.deepEqual(JSON.parse(new TextDecoder().decode(built)), {
      version: 1,
      environment,
      actors: [{
        id: "A",
        name: "A",
        parentId: null,
        visible: true,
        transform: {
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 }
        },
        components: []
      }, {
        id: "B",
        name: "B",
        parentId: "A",
        visible: true,
        transform: {
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 }
        },
        components: []
      }]
    });
  });
});

describe("scene kind create", () => {
  test("starts a new scene empty", async() => {
    const handler = sceneAssetKind();
    const state = handler.create("scene-1");

    const decoded = SCENE_FILE.decode(await handler.serialize(state));

    assert.deepEqual(decoded.nodes, []);
    assert.equal(decoded.environment, null);
  });

  test("refuses an instance of the scene it creates", () => {
    const state = sceneAssetKind().create("scene-1");

    assert.equal(state.accepts({
      action: "node-added",
      nodes: [actor("P", { prefab: { id: "scene-1", kind: "scene" } })]
    }), false);
    assert.equal(state.accepts({
      action: "node-added",
      nodes: [actor("P", { prefab: kScene })]
    }), true);
  });
});
