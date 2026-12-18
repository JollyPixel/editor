// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  SceneActorFile,
  SceneComponentFile,
  SceneInstance
} from "../../../src/systems/scene/file/index.ts";
import { HEIGHTS_DEFINITION } from "../../helpers/scene/sceneFields.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";
import {
  createInstance,
  type TagComponent
} from "../../helpers/scene/sceneInstance.ts";

function banks(
  component: string
): Pick<SceneComponentFile, "bindings"> {
  return {
    bindings: {
      banks: { component, output: "slice" }
    }
  };
}

function prefabInstance(
  id: string,
  sceneId: string,
  overrides?: SceneActorFile["overrides"]
): SceneActorFile {
  return createActorFile(id, {
    prefab: { id: sceneId, kind: "scene" },
    overrides
  });
}

function readBindings(
  instance: SceneInstance,
  id: string
) {
  return (instance.component(id) as TagComponent).componentContext.bindings;
}

describe("Systems.SceneInstance bindings", () => {
  test("reads the source built now, whichever order they are built in", () => {
    const { instance } = createInstance("edit", { definitions: [HEIGHTS_DEFINITION] });
    const terrain = createComponentFile("terrain", "Heights");
    instance.add([
      createActorFile("sea", {
        components: [{
          ...createComponentFile("water", "Tag"),
          bindings: {
            banks: { component: "terrain", output: "slice" },
            shore: { component: "water", output: "slice" },
            foam: null
          }
        }]
      }),
      createActorFile("island", { components: [terrain] })
    ]);
    const bindings = readBindings(instance, "water");

    assert.deepEqual(bindings.field("banks"), {
      source: instance.component("terrain"),
      output: "slice"
    });
    assert.deepEqual(
      ["shore", "foam", "unknown"].map((name) => bindings.field(name)),
      [null, null, null]
    );

    instance.removeComponent("terrain");
    assert.strictEqual(bindings.field("banks"), null);

    instance.rebuildComponent("island", terrain);
    assert.strictEqual(bindings.field("banks")?.source, instance.component("terrain"));
  });

  test("binds each prefab instance to its own components, or to those an override names", () => {
    const scenes = new Map([
      ["island", [createActorFile("land", {
        components: [
          { ...createComponentFile("water", "Tag"), ...banks("terrain") },
          createComponentFile("terrain", "Heights")
        ]
      })]],
      ["bay", [prefabInstance("i", "island")]],
      ["lagoon", [
        prefabInstance("i", "island", { components: { water: banks("reef") } }),
        createActorFile("shore", { components: [createComponentFile("reef", "Heights")] })
      ]]
    ]);
    const { instance } = createInstance("edit", {
      prefabs: {
        find: (sceneId) => {
          const actors = scenes.get(sceneId);

          return actors === undefined ? null : { actors };
        }
      },
      definitions: [HEIGHTS_DEFINITION]
    });
    instance.add([
      prefabInstance("a", "island"),
      prefabInstance("b", "bay"),
      prefabInstance("l", "lagoon"),
      createActorFile("level", { components: [createComponentFile("sea", "Heights")] })
    ]);

    for (const [water, source] of [
      ["a/water", "a/terrain"],
      ["b/i/water", "b/i/terrain"],
      ["l/i/water", "l/reef"]
    ]) {
      assert.strictEqual(
        readBindings(instance, water).field("banks")?.source,
        instance.component(source)
      );
    }

    const built = instance.component("b/i/water");
    instance.override("b", { components: { "i/water": banks("sea") } });

    assert.notStrictEqual(instance.component("b/i/water"), built);
    assert.strictEqual(
      readBindings(instance, "b/i/water").field("banks")?.source,
      instance.component("sea")
    );
  });
});
