// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  SceneActorFile,
  SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";
import {
  createInstance,
  TAG_DEFINITION,
  TagComponent
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

function createPine(
  content: Partial<SceneTemplateFile>
): SceneTemplateFile {
  return {
    id: "pine",
    name: "pine",
    components: [],
    actors: [],
    ...content
  };
}

function createPineInstance(
  content: Partial<SceneTemplateFile>,
  ownLabels: readonly string[]
) {
  let pine = createPine(content);
  const { instance } = createInstance("edit", {
    templates: { find: () => pine }
  });
  instance.add([createActorFile("a", {
    template: { id: "pine" },
    components: ownLabels.map((label) => createComponentFile(label, "Tag", { label }))
  })]);

  return {
    instance,
    refresh: (next: Partial<SceneTemplateFile>) => {
      pine = createPine(next);
      instance.refreshTemplate("pine");
    },
    labels: () => Array.from(
      instance.actor("a")?.findComponents(TagComponent) ?? [],
      ({ label }) => label
    )
  };
}

function createLabelledTree(
  label: string
): SceneActorFile[] {
  return [createActorFile("trunk", {
    components: [createComponentFile("leaf", "Label", { label })]
  })];
}

describe("Systems.SceneInstance refresh", () => {
  test("keeps the template components before the instance's own when it expands again", () => {
    const needles = createComponentFile("needles", "Tag", { label: "green" });
    const bark = createComponentFile("bark", "Tag", { label: "brown" });
    const { refresh, labels } = createPineInstance(
      { components: [needles] },
      ["first", "second"]
    );
    assert.deepEqual(labels(), ["green", "first", "second"]);

    refresh({ components: [needles, bark] });

    assert.deepEqual(labels(), ["green", "brown", "first", "second"]);
  });

  test("keeps the instance's own components when the template has none", () => {
    const { instance, refresh } = createPineInstance(
      { actors: [createActorFile("trunk")] },
      ["own"]
    );
    const own = instance.component("own");
    assert.ok(own);

    refresh({ actors: [createActorFile("stump")] });

    assert.ok(instance.actor("a/stump"));
    assert.strictEqual(instance.component("own"), own);
  });

  test("updates the instances a failed refresh did not reach on the next one", () => {
    let actors = createLabelledTree("v1");
    const applied: string[] = [];
    const { instance } = createInstance("edit", {
      prefabs: {
        find: () => {
          return { actors };
        }
      },
      definitions: [{
        ...TAG_DEFINITION,
        type: "Label",
        apply: (component, label) => {
          if (component === instance.component("a/leaf")) {
            throw new Error("broken leaf");
          }
          applied.push(label);
        }
      }]
    });
    instance.add(["a", "b"].map((id) => createActorFile(id, {
      prefab: { id: "tree", kind: "scene" }
    })));

    actors = createLabelledTree("v2");
    assert.throws(() => instance.refresh("tree"), /broken leaf/);
    assert.deepEqual(instance.expansion.component("b/leaf")?.data, { label: "v1" });

    instance.refresh("tree");

    assert.deepEqual(applied, ["v2"]);
    assert.deepEqual(instance.expansion.component("b/leaf")?.data, { label: "v2" });
  });
});
