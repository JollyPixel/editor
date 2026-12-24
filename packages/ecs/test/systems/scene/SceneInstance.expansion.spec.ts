// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RenderHints } from "../../../src/actor/index.ts";
import {
  expandedSceneFile,
  sceneTemplates,
  type SceneActorFile
} from "../../../src/systems/scene/file/index.ts";
import { createInstance } from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs,
  createTemplateFile,
  transformAt
} from "../../helpers/scene/sceneFile.ts";

// CONSTANTS
const kTrunk = createActorFile("trunk", {
  components: [
    createComponentFile("leaf", "Tag", { label: "oak" }),
    createComponentFile("bark", "Tag", { label: "rough" })
  ]
});
const kForest = createPrefabs({
  tree: [kTrunk, createActorFile("crown", { parentId: "trunk" })],
  grove: [createPrefabInstance("t", "tree"), createActorFile("path")]
});
const kPine = createTemplateFile("pine", {
  components: [createComponentFile("needles", "Tag", { label: "green" })],
  actors: [
    createActorFile("trunk", { layers: 0b10 }),
    createActorFile("cone", { parentId: "trunk", template: { id: "rock" } })
  ],
  render: { static: false, batch: true }
});
const kTemplates = {
  templates: [kPine, createTemplateFile("rock", { actors: [createActorFile("pebble")] })]
};

function pineInstance(
  overrides: Partial<SceneActorFile> = {}
): SceneActorFile {
  return createActorFile("a", {
    template: { id: "pine" },
    components: [createComponentFile("own", "Tag", { label: "mine" })],
    ...overrides
  });
}

function ids(
  files: Iterable<{ id: string; }>
): string[] {
  return Array.from(files, ({ id }) => id);
}

describe("SceneInstance prefabs", () => {
  test("expand under their own root with path ids, until they are removed", () => {
    const { tree, instance, actor, tag } = createInstance({
      prefabs: kForest,
      actors: [
        createPrefabInstance("g", "grove"),
        { ...createPrefabInstance("a", "tree"), name: "Tree A", visible: false },
        createActorFile("rock")
      ]
    });
    const { expansion } = instance;
    assert.deepEqual([...instance.actorIds()], [
      "g", "g/t", "g/t/trunk", "g/t/crown", "g/path", "a", "a/trunk", "a/crown", "rock"
    ]);
    assert.deepEqual(tree.children, ["g", "a", "rock"].map(actor));
    assert.deepEqual([actor("a").name, actor("a").transform.visible], ["Tree A", false]);
    assert.equal(actor("a/trunk").parent, actor("a"));
    assert.equal(actor("g/t/crown").parent, actor("g/t/trunk"));
    assert.equal(tag("a/leaf").actor, actor("a/trunk"));
    assert.equal(tag("a/leaf").label, "oak");
    assert.deepEqual([...expansion.sceneIds()], ["grove", "tree"]);
    assert.deepEqual(ids(expansion.ownActors("g")), ["g/t", "g/path"]);
    assert.deepEqual(ids(expansion.actors("g")), ["g/t", "g/t/trunk", "g/t/crown", "g/path"]);
    assert.deepEqual(expansion.component("g/t/leaf")?.data, { label: "oak" });
    assert.equal(expansion.actor("g/t/branch"), null);
    assert.equal(expansion.actor("g"), null);
    instance.remove("g");
    assert.equal(expansion.actor("g/t/trunk"), null);
    assert.equal(expansion.component("g/t/leaf"), null);
    assert.deepEqual([...expansion.sceneIds()], ["tree"]);
  });

  test("stop at their own scene or template and at one being expanded, with a warning each", () => {
    const { instance, warnings } = createInstance({
      sceneId: "level",
      prefabs: createPrefabs({
        level: [createActorFile("never")],
        house: [createPrefabInstance("door", "room")],
        room: [createActorFile("lamp"), createPrefabInstance("back", "house")]
      }),
      templates: sceneTemplates({
        templates: [
          createTemplateFile("loop", {
            actors: [createActorFile("again", { template: { id: "loop" } })]
          })
        ]
      }),
      actors: [
        createPrefabInstance("h", "house"),
        createPrefabInstance("self", "level"),
        createActorFile("l", { template: { id: "loop" } })
      ]
    });
    assert.deepEqual(
      [...instance.actorIds()],
      ["h", "h/door", "h/door/lamp", "h/door/back", "self", "l", "l/again"]
    );
    assert.equal(warnings.length, 3);
  });

  test("keep neither an actor that was not built nor an instance whose id is taken", () => {
    const { instance } = createInstance({
      prefabs: createPrefabs({
        tree: [kTrunk, createActorFile("orphan", { parentId: "gone" })]
      }),
      actors: [createPrefabInstance("a", "tree"), createPrefabInstance("a", "gone")]
    });
    assert.deepEqual(ids(instance.expansion.ownActors("a")), ["a/trunk"]);
    assert.deepEqual([...instance.expansion.sceneIds()], ["tree"]);
    instance.clear();
    assert.deepEqual([...instance.expansion.sceneIds()], []);
  });

  test("find an expanded component whose definition built nothing", () => {
    const { instance } = createInstance({
      prefabs: createPrefabs({
        tree: [
          createActorFile("trunk", {
            components: [createComponentFile("seed", "Dormant", { label: "oak" })]
          })
        ]
      }),
      definitions: [{ type: "Dormant", parse: (data) => data, create: () => null }],
      actors: [createPrefabInstance("t", "tree")]
    });
    assert.equal(instance.component("t/seed"), null);
    assert.deepEqual(instance.expansion.component("t/seed")?.data, { label: "oak" });
  });
});

describe("SceneInstance templates", () => {
  test("give each instance their components first, their actors and their hints", () => {
    const { instance, actor, tag } = createInstance({
      mode: "play",
      templates: sceneTemplates(kTemplates)
    });
    const found: (string | undefined)[] = [];
    instance.on("componentBuilt", ({ id }) => {
      found.push(instance.expansion.component(id)?.id);
    });
    instance.add([pineInstance({ render: { static: true } })]);
    assert.deepEqual(found, ["a/needles", undefined]);
    assert.deepEqual([...actor("a").components], [tag("a/needles"), tag("own")]);
    assert.deepEqual([...instance.actorIds()], ["a", "a/trunk", "a/cone", "a/cone/pebble"]);
    assert.equal(actor("a/cone").parent, actor("a/trunk"));
    assert.deepEqual(actor("a").render, new RenderHints(false, true));
    assert.equal(actor("a/trunk").render, actor("a").render);
    assert.deepEqual(ids(instance.expansion.ownActors("a")), ["a/trunk", "a/cone"]);
    assert.deepEqual(ids(instance.expansion.ownComponents("a")), ["a/needles"]);
    assert.deepEqual([...instance.expansion.sceneIds()], []);
    assert.deepEqual(
      expandedSceneFile({ actors: [pineInstance()], ...kTemplates })
        .map(({ id, components }) => [id, ids(components)]),
      [["a", ["a/needles", "own"]], ["a/trunk", []], ["a/cone", []], ["a/cone/pebble", []]]
    );
  });

  test("leave an instance of a missing one as a plain actor", () => {
    const { instance, actor, tag } = createInstance({ actors: [pineInstance()] });
    assert.deepEqual([...actor("a").components], [tag("own")]);
    assert.deepEqual([...instance.actorIds()], ["a"]);
    assert.deepEqual([...instance.expansion.ownActors("missing")], []);
    assert.deepEqual([...instance.expansion.ownComponents("a")], []);
  });

  test("of another scene resolve their own template references there", () => {
    const scene = { id: "library", kind: "scene" };
    const { instance } = createInstance({
      prefabs: createPrefabs({ library: { actors: [], ...kTemplates } }),
      actors: [pineInstance({ template: { id: "pine", scene } })]
    });
    assert.notEqual(instance.actor("a/cone/pebble"), null);
    assert.deepEqual(instance.expansion.actor("a/cone")?.template, { id: "rock", scene });
    assert.deepEqual([...instance.expansion.sceneIds()], ["library"]);
  });
});

describe("SceneInstance overrides", () => {
  test("change the expanded actors and components, ignoring paths the scene lacks", () => {
    const bark = { id: "bark", kind: "texture" };
    const { instance, resolved, actor, tag } = createInstance({
      prefabs: kForest,
      actors: [
        createPrefabInstance("a", "tree", {
          actors: {
            trunk: { name: "Birch", visible: false, transform: { position: { x: 2, y: 0, z: 0 } } },
            gone: { name: "Gone" }
          },
          components: { leaf: { data: { label: "birch" }, assets: { map: bark } } }
        })
      ]
    });
    const trunk = actor("a/trunk");
    assert.deepEqual([trunk.name, trunk.transform.visible], ["Birch", false]);
    assert.equal(trunk.transform.local.position.x, 2);
    assert.equal(tag("a/leaf").label, "birch");
    assert.equal(tag("a/leaf").built.assets.resolve("map"), "value:bark");
    assert.deepEqual(resolved, [bark]);
    assert.equal(instance.actor("a/gone"), null);
  });

  test("are handed down to a nested instance, field by field over its own", () => {
    const [map, empty] = ["map", "empty"].map((id) => {
      return { id, kind: "texture" };
    });
    const [sea, lake] = ["sea", "lake"].map((component) => {
      return { component, output: "slice" };
    });
    const { instance } = createInstance({
      prefabs: createPrefabs({
        tree: [kTrunk],
        grove: [
          createPrefabInstance("t", "tree", {
            actors: {
              trunk: { name: "Grove trunk", visible: false, transform: transformAt(1, 0, 0) }
            },
            components: {
              leaf: { data: { label: "pine", age: 1 }, assets: { map }, bindings: { banks: sea } }
            }
          })
        ]
      }),
      actors: [
        createPrefabInstance("g", "grove", {
          actors: {
            "t/trunk": { name: "Level trunk", transform: { scale: { x: 2, y: 2, z: 2 } } }
          },
          components: {
            "t/leaf": { data: { label: "elm" }, assets: { empty }, bindings: { shore: lake } }
          }
        })
      ]
    });
    assert.partialDeepStrictEqual(instance.expansion.actor("g/t/trunk"), {
      name: "Level trunk",
      visible: false,
      transform: { position: { x: 1, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } }
    });
    assert.deepEqual(instance.expansion.component("g/t/leaf"), {
      id: "g/t/leaf",
      type: "Tag",
      data: { label: "elm", age: 1 },
      assets: { map, empty },
      bindings: { banks: { ...sea, component: "g/sea" }, shore: lake }
    });
  });

  test("apply to a live instance and rebuild only the components they change", () => {
    const { instance, actor, tag } = createInstance({
      prefabs: kForest,
      templates: sceneTemplates(kTemplates),
      actors: [createPrefabInstance("g", "grove"), pineInstance()]
    });
    const [trunk, bark, cone] = [actor("g/t/trunk"), tag("g/t/bark"), actor("a/cone")];
    instance.override("g", {
      actors: { "t/trunk": { name: "Birch" } },
      components: { "t/leaf": { data: { label: "birch" } } }
    });
    instance.override("a", {
      actors: { cone: { layers: 0b100 } },
      components: { needles: { data: { label: "red" } } }
    });
    assert.deepEqual([actor("g/t/trunk"), tag("g/t/bark")], [trunk, bark]);
    assert.deepEqual([trunk.name, tag("g/t/leaf").label], ["Birch", "birch"]);
    assert.equal(instance.expansion.actor("g/t/trunk")?.name, "Birch");
    assert.deepEqual(instance.expansion.component("g/t/leaf")?.data, { label: "birch" });
    assert.deepEqual([cone.layers.bits, tag("a/needles").label], [0b100, "red"]);
    assert.equal(actor("a/trunk").layers.bits, 0b10);
    instance.override("g", undefined);
    instance.override("a", undefined);
    assert.deepEqual([trunk.name, tag("g/t/leaf").label], ["trunk", "oak"]);
    assert.deepEqual([cone.layers.bits, tag("a/needles").label], [1, "green"]);
  });
});
