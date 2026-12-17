// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  expandedSceneFile,
  sceneTemplates,
  type SceneActorFile,
  type ScenePrefabFile,
  type ScenePrefabs,
  type SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";
import {
  createInstance,
  type TagComponent
} from "../../helpers/scene/sceneInstance.ts";
import {
  createActorFile,
  createComponentFile
} from "../../helpers/scene/sceneFile.ts";

function templateFile(
  id: string,
  options: Partial<SceneTemplateFile> = {}
): SceneTemplateFile {
  return {
    id,
    name: id,
    components: [],
    actors: [],
    ...options
  };
}

function templateInstance(
  id: string,
  templateId: string,
  options: Partial<SceneActorFile> & { scene?: string; } = {}
): SceneActorFile {
  const { scene, ...rest } = options;

  return createActorFile(id, {
    template: {
      id: templateId,
      ...scene === undefined ? {} : { scene: { id: scene, kind: "scene" } }
    },
    ...rest
  });
}

function prefabs(
  scenes: Map<string, ScenePrefabFile>
): ScenePrefabs {
  return {
    find: (sceneId) => scenes.get(sceneId) ?? null
  };
}

function tagLabel(
  component: unknown
): string {
  return (component as TagComponent).label;
}

describe("Systems.SceneInstance templates", () => {
  test("gives each instance the template components and builds the template actors under it", () => {
    const templates = sceneTemplates({
      templates: [templateFile("pine", {
        components: [createComponentFile("needles", "Tag", { label: "green" })],
        actors: [
          createActorFile("trunk"),
          createActorFile("cone", { parentId: "trunk" })
        ]
      })]
    });
    const { instance } = createInstance("edit", { templates });

    instance.add([
      templateInstance("a", "pine", {
        components: [createComponentFile("own", "Tag", { label: "mine" })]
      }),
      templateInstance("b", "pine")
    ]);

    const a = instance.actor("a");
    assert.ok(a);
    const needlesComponent = instance.component("a/needles");
    assert.ok(needlesComponent);
    assert.strictEqual(needlesComponent.actor, a);
    assert.strictEqual(tagLabel(instance.component("a/needles")), "green");
    const ownComponent = instance.component("own");
    assert.ok(ownComponent);
    assert.strictEqual(ownComponent.actor, a);
    const trunkActor = instance.actor("a/trunk");
    assert.ok(trunkActor);
    assert.strictEqual(trunkActor.parent, a);
    const coneActor = instance.actor("a/cone");
    assert.ok(coneActor);
    assert.strictEqual(coneActor.parent, instance.actor("a/trunk"));
    const needles = instance.component("b/needles");
    assert.ok(needles);
    assert.strictEqual(needles.actor, instance.actor("b"));
    assert.deepEqual(
      [...instance.expansion.ownComponents("a")].map(({ id }) => id),
      ["a/needles"]
    );
    assert.deepEqual(instance.expansion.component("a/needles")?.data, { label: "green" });
  });

  test("lists the actors an instance expands itself, without those of nested instances", () => {
    const templates = sceneTemplates({
      templates: [
        templateFile("pine", {
          actors: [
            createActorFile("trunk"),
            templateInstance("cone", "rock", { parentId: "trunk" })
          ]
        }),
        templateFile("rock", {
          actors: [createActorFile("pebble")]
        })
      ]
    });
    const { instance } = createInstance("edit", { templates });

    instance.add([templateInstance("a", "pine")]);

    assert.deepEqual(
      [...instance.expansion.ownActors("a")].map(({ id }) => id),
      ["a/trunk", "a/cone"]
    );
    assert.deepEqual(
      [...instance.expansion.actors("a")].map(({ id }) => id),
      ["a/trunk", "a/cone", "a/cone/pebble"]
    );
    assert.deepEqual([...instance.expansion.ownActors("missing")], []);
  });

  test("applies overrides to the template components and actors", () => {
    const templates = sceneTemplates({
      templates: [templateFile("pine", {
        components: [createComponentFile("needles", "Tag", { label: "green" })],
        actors: [createActorFile("trunk")]
      })]
    });
    const { instance } = createInstance("edit", { templates });
    instance.add([templateInstance("a", "pine", {
      overrides: {
        actors: { trunk: { name: "Birch" } },
        components: { needles: { data: { label: "red" } } }
      }
    })]);

    const trunkActor = instance.actor("a/trunk");
    assert.ok(trunkActor);
    assert.strictEqual(trunkActor.name, "Birch");
    assert.strictEqual(tagLabel(instance.component("a/needles")), "red");

    instance.override("a", undefined);

    assert.strictEqual(instance.actor("a/trunk")?.name, "trunk");
    assert.strictEqual(tagLabel(instance.component("a/needles")), "green");
  });

  test("updates live instances in place when the template keeps its structure", () => {
    const files = [templateFile("pine", {
      components: [createComponentFile("needles", "Tag", { label: "green" })],
      actors: [createActorFile("trunk")]
    })];
    const { instance } = createInstance("edit", {
      templates: { find: (id) => files.find((file) => file.id === id) ?? null }
    });
    instance.add([templateInstance("a", "pine")]);
    const trunk = instance.actor("a/trunk");
    assert.ok(trunk);

    files[0] = templateFile("pine", {
      components: [createComponentFile("needles", "Tag", { label: "blue" })],
      actors: [createActorFile("trunk", { name: "Stem" })]
    });
    instance.refreshTemplate("pine");

    assert.strictEqual(instance.actor("a/trunk"), trunk);
    assert.strictEqual(trunk.name, "Stem");
    assert.strictEqual(tagLabel(instance.component("a/needles")), "blue");

    files[0] = templateFile("pine", {
      actors: [createActorFile("stump")]
    });
    instance.refreshTemplate("pine");

    assert.strictEqual(trunk.pendingForDestruction, true);
    assert.strictEqual(instance.component("a/needles"), null);
    const stumpActor = instance.actor("a/stump");
    assert.ok(stumpActor);
    assert.strictEqual(stumpActor.parent, instance.actor("a"));
  });

  test("finds the file of a template component while it is being built", () => {
    const { instance } = createInstance("edit", {
      templates: sceneTemplates({
        templates: [templateFile("pine", {
          components: [createComponentFile("needles", "Tag")]
        })]
      })
    });
    const found: (string | undefined)[] = [];
    instance.on("componentBuilt", ({ id }) => {
      found.push(instance.expansion.component(id)?.id);
    });

    instance.add([templateInstance("a", "pine")]);

    assert.deepEqual(found, ["a/needles"]);
  });

  test("leaves an instance of a missing template as a plain actor", () => {
    const { instance } = createInstance("edit");

    instance.add([templateInstance("a", "gone", {
      components: [createComponentFile("own", "Tag")]
    })]);

    assert.ok(instance.actor("a") !== null);
    assert.ok(instance.component("own") !== null);
    assert.deepEqual([...instance.expansion.ownComponents("a")], []);
  });

  test("stops a template that holds an instance of itself", () => {
    const templates = sceneTemplates({
      templates: [templateFile("loop", {
        actors: [templateInstance("again", "loop")]
      })]
    });
    const { instance, warnings } = createInstance("edit", { templates });

    instance.add([templateInstance("a", "loop")]);

    assert.ok(instance.actor("a/again") !== null);
    assert.strictEqual(instance.actor("a/again/again"), null);
    assert.strictEqual(warnings().length, 1);
  });

  test("finds the templates of another scene and resolves its own template references there", () => {
    const scenes = new Map<string, ScenePrefabFile>([["library", {
      actors: [],
      templates: [
        templateFile("rock", {
          components: [createComponentFile("stone", "Tag", { label: "granite" })]
        }),
        templateFile("cairn", {
          actors: [templateInstance("base", "rock")]
        })
      ]
    }]]);
    const { instance } = createInstance("edit", { prefabs: prefabs(scenes) });

    instance.add([templateInstance("c", "cairn", { scene: "library" })]);

    assert.strictEqual(tagLabel(instance.component("c/base/stone")), "granite");
    assert.deepEqual(instance.expansion.actor("c/base")?.template, {
      id: "rock",
      scene: { id: "library", kind: "scene" }
    });
    assert.deepEqual([...instance.expansion.sceneIds()], ["library"]);
  });

  test("lists the template components with the instance when expanding a scene file", () => {
    const actors = [...expandedSceneFile(
      {
        actors: [templateInstance("a", "pine", { components: [createComponentFile("own", "Tag")] })],
        templates: [templateFile("pine", {
          components: [createComponentFile("needles", "Tag")],
          actors: [createActorFile("trunk")]
        })]
      },
      { find: () => null },
      "level"
    )];

    assert.deepEqual(
      actors.map(({ id, components }) => [id, components.map((component) => component.id)]),
      [["a", ["a/needles", "own"]], ["a/trunk", []]]
    );
  });
});
