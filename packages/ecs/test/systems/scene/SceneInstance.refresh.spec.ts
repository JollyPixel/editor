// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  SceneActorFile,
  ScenePrefabFile,
  SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";
import {
  createInstance,
  TAG_DEFINITION,
  TagComponent,
  TEXTURE_ASSET
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile,
  createPrefabInstance,
  createPrefabs,
  createTemplateFile
} from "../../helpers/scene/sceneFile.ts";

function createForest(
  actors: SceneActorFile[]
) {
  const scenes: Record<string, SceneActorFile[] | ScenePrefabFile> = {
    tree: [createActorFile("trunk")],
    grove: [createPrefabInstance("t", "tree")]
  };

  return { scenes, ...createInstance({ prefabs: createPrefabs(scenes), actors }) };
}

describe("SceneInstance.refresh", () => {
  test("updates in place, under its overrides, a scene that keeps its structure", () => {
    const { scenes, instance, actor } = createForest([
      createPrefabInstance("a", "tree", { actors: { trunk: { visible: false } } })
    ]);
    const trunk = actor("a/trunk");
    scenes.tree = [createActorFile("trunk", { name: "Stem" })];
    instance.refresh("tree");
    assert.equal(actor("a/trunk"), trunk);
    assert.deepEqual([trunk.name, trunk.transform.visible], ["Stem", false]);
  });

  test("expands every instance again, nested ones included, once the structure changes", () => {
    const { scenes, instance, actor } = createForest([
      createPrefabInstance("a", "tree"),
      createPrefabInstance("g", "grove"),
      createPrefabInstance("removed", "tree")
    ]);
    instance.remove("removed");
    instance.add([createActorFile("removed")]);
    const trunk = actor("a/trunk");
    scenes.tree = [createActorFile("stump")];
    instance.refresh("tree");
    assert.equal(trunk.status, "destroyed");
    assert.deepEqual(
      new Set(instance.actorIds()),
      new Set(["a", "a/stump", "g", "g/t", "g/t/stump", "removed"])
    );
    assert.equal(actor("g/t/stump").parent, actor("g/t"));
    Reflect.deleteProperty(scenes, "tree");
    instance.refresh("tree");
    assert.deepEqual(new Set(instance.actorIds()), new Set(["a", "g", "g/t", "removed"]));
  });

  test("expands only the outermost instance a change reaches", () => {
    function library(child: string, ...signs: SceneActorFile[]): ScenePrefabFile {
      return {
        actors: [
          createActorFile("p", {
            template: { id: "pine", scene: { id: "library", kind: "scene" } }
          }),
          ...signs
        ],
        templates: [createTemplateFile("pine", {
          components: [createComponentFile("needles", "Tag")],
          actors: [createActorFile(child)]
        })]
      };
    }
    const { scenes, instance, warnings } = createForest([]);
    scenes.library = library("trunk");
    instance.add([createPrefabInstance("l", "library")]);
    let built = 0;
    instance.on("componentBuilt", () => built++);
    scenes.library = library("stem", createActorFile("sign"));
    instance.refresh("library");
    assert.deepEqual([...instance.actorIds()], ["l", "l/p", "l/p/stem", "l/sign"]);
    assert.equal(built, 1);
    assert.deepEqual(warnings, []);
  });

  test("updates the instances a failed refresh did not reach on the next one", () => {
    function labelled(label: string) {
      return [createActorFile("trunk", {
        components: [createComponentFile("leaf", "Label", { label })]
      })];
    }
    const scenes = { tree: labelled("v1") };
    const applied: string[] = [];
    const { instance } = createInstance({
      prefabs: createPrefabs(scenes),
      definitions: [{
        ...TAG_DEFINITION,
        type: "Label",
        apply: (component, label) => {
          if (component === instance.component("a/leaf")) {
            throw new Error("broken leaf");
          }
          applied.push(label);
        }
      }],
      actors: [createPrefabInstance("a", "tree"), createPrefabInstance("b", "tree")]
    });
    scenes.tree = labelled("v2");
    assert.throws(() => instance.refresh("tree"), /broken leaf/);
    assert.deepEqual(instance.expansion.component("b/leaf")?.data, { label: "v1" });
    instance.refresh("tree");
    assert.deepEqual(applied, ["v2"]);
    assert.deepEqual(instance.expansion.component("b/leaf")?.data, { label: "v2" });
  });
});

describe("SceneInstance.refreshTemplate", () => {
  function createPine(
    content: Partial<SceneTemplateFile>
  ) {
    let pine = createTemplateFile("pine", content);
    const setup = createInstance({
      templates: { find: () => pine },
      actors: [
        createActorFile("a", {
          template: { id: "pine" },
          components: ["first", "second"].map(
            (label) => createComponentFile(label, "Tag", { label })
          )
        })
      ]
    });

    return {
      ...setup,
      refresh(next: Partial<SceneTemplateFile>) {
        pine = createTemplateFile("pine", next);
        setup.instance.refreshTemplate("another");
        setup.instance.refreshTemplate("pine");
      },
      labels: () => Array.from(setup.actor("a").findComponents(TagComponent), ({ label }) => label)
    };
  }

  test("updates in place a template that keeps its structure", () => {
    const needles = createComponentFile("needles", "Tag", { label: "green" });
    const { refresh, actor, tag } = createPine({
      components: [needles],
      actors: [createActorFile("trunk")]
    });
    const [trunk, own] = [actor("a/trunk"), tag("first")];
    refresh({
      components: [{ ...needles, data: { label: "blue" } }],
      actors: [createActorFile("trunk", { name: "Stem" })]
    });
    assert.equal(actor("a/trunk"), trunk);
    assert.equal(trunk.name, "Stem");
    assert.equal(tag("a/needles").label, "blue");
    assert.equal(tag("first"), own);
  });

  test("replaces its actors, and its components before the instance's own", () => {
    const needles = createComponentFile("needles", "Tag", { label: "green" });
    const bark = createComponentFile("bark", "Tag", { label: "brown" });
    const { refresh, instance, actor, tag, labels } = createPine({
      components: [needles],
      actors: [createActorFile("trunk")]
    });
    refresh({ components: [needles, bark], actors: [createActorFile("stump")] });
    assert.deepEqual(labels(), ["green", "brown", "first", "second"]);
    assert.equal(instance.actor("a/trunk"), null);
    assert.equal(actor("a/stump").parent, actor("a"));
    const own = tag("first");
    refresh({});
    assert.deepEqual(labels(), ["first", "second"]);
    assert.equal(tag("first"), own);
    assert.deepEqual([...instance.actorIds()], ["a"]);
  });
});

describe("SceneInstance.refreshAsset", () => {
  function createTextured() {
    const loaded = new Set(["value:a"]);
    const setup = createInstance({
      definitions: [{
        ...TAG_DEFINITION,
        type: "Textured",
        apply: () => true,
        create: (actor, label, context) => (
          loaded.has(context.assets.resolveSlot("map", TEXTURE_ASSET) ?? "") ?
            TAG_DEFINITION.create(actor, label, context) :
            null
        )
      }],
      actors: [
        createActorFile("actor", {
          components: ["a", "b"].map((id) => createComponentFile(id, "Textured", { label: "old" }, {
            map: { kind: "texture", id }
          }))
        })
      ]
    });

    return { ...setup, loaded };
  }

  test("builds again every component that references it, built or waiting", () => {
    const { instance, loaded, tag } = createTextured();
    const built = tag("a");
    assert.equal(instance.component("b"), null);
    assert.equal(instance.applyComponent("b", "Textured", { label: "new" }), false);
    loaded.add("value:b");
    assert.equal(instance.refreshAsset("b"), true);
    assert.equal(tag("b").label, "old");
    assert.equal(tag("a"), built);
    assert.equal(instance.applyComponent("a", "Textured", { label: "new" }), true);
    assert.equal(instance.refreshAsset("a"), true);
    assert.notEqual(tag("a"), built);
    assert.equal(tag("a").label, "new");
  });

  test("forgets the components waiting for it when their actor goes", () => {
    const { instance } = createTextured();
    assert.equal(instance.refreshAsset("unused"), false);
    assert.equal(instance.refreshAsset("b"), true);
    instance.remove("actor");
    assert.equal(instance.refreshAsset("b"), false);
  });
});
