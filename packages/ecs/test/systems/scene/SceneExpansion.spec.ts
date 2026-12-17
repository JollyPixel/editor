// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SceneExpansion,
  type ExpansionVisitor
} from "../../../src/systems/scene/file/SceneExpansion.ts";
import type {
  SceneActorFile,
  ScenePrefabFile,
  SceneTemplateFile
} from "../../../src/systems/scene/file/index.ts";
import {
  createActorFile,
  createComponentFile,
  createWarningLogger
} from "../../helpers/scene/sceneFile.ts";

function prefabInstance(
  id: string,
  sceneId: string,
  overrides: Partial<SceneActorFile> = {}
): SceneActorFile {
  return createActorFile(id, {
    prefab: { id: sceneId, kind: "scene" },
    ...overrides
  });
}

function pineTemplate(
  child: string
): SceneTemplateFile {
  return {
    id: "pine",
    name: "pine",
    components: [createComponentFile("needles", "Tag")],
    actors: [
      createActorFile(child),
      createActorFile("cone", { parentId: child })
    ]
  };
}

function createExpansion(
  options: {
    scenes?: Record<string, ScenePrefabFile>;
    templates?: Record<string, SceneTemplateFile>;
    sceneId?: string;
  } = {}
) {
  const { scenes = {}, templates = {}, sceneId } = options;
  const { logger, warnings } = createWarningLogger();
  const expansion = new SceneExpansion({
    prefabs: { find: (id) => scenes[id] ?? null },
    templates: { find: (id) => templates[id] ?? null },
    sceneId
  }, logger);

  return { expansion, scenes, templates, warnings };
}

function createVisitor(
  refused: readonly string[] = []
) {
  const visited: SceneActorFile[] = [];
  const components: string[] = [];
  const visitor: ExpansionVisitor = {
    accepts: (file) => !refused.includes(file.id),
    addActor: (file) => {
      visited.push(file);
    },
    addTemplateComponents: (instanceId, entries) => {
      for (const { id } of entries) {
        components.push(`${instanceId}:${id}`);
      }
    }
  };

  return {
    visitor,
    visited,
    components,
    ids: () => visited.map(({ id }) => id)
  };
}

describe("SceneExpansion", () => {
  test("visits an instance before the actors it expands, at every level", () => {
    const { expansion } = createExpansion({
      scenes: {
        grove: { actors: [prefabInstance("t", "tree"), createActorFile("path")] },
        tree: { actors: [createActorFile("trunk")] }
      }
    });
    const { visitor, ids } = createVisitor();

    expansion.expand([prefabInstance("g", "grove"), createActorFile("rock")], visitor);

    assert.deepEqual(ids(), ["g", "g/t", "g/t/trunk", "g/path", "rock"]);
    assert.deepEqual([...expansion.sceneIds()], ["grove", "tree"]);
  });

  test("gives a template instance the template components first and the template hints", () => {
    const { expansion } = createExpansion({
      templates: {
        pine: {
          id: "pine",
          name: "pine",
          components: [createComponentFile("needles", "Tag")],
          actors: [],
          render: { batch: true }
        }
      }
    });
    const { visitor, visited } = createVisitor();

    expansion.expand([createActorFile("a", {
      template: { id: "pine" },
      render: { static: true, batch: false },
      components: [createComponentFile("own", "Tag")]
    })], visitor);

    const [root] = visited;
    assert.deepEqual(root.components.map(({ id }) => id), ["a/needles", "own"]);
    assert.deepEqual(root.render, { static: true, batch: true });
  });

  test("neither expands nor keeps an instance its visitor refuses", () => {
    const { expansion } = createExpansion({
      scenes: {
        grove: { actors: [prefabInstance("t", "tree")] },
        tree: { actors: [createActorFile("trunk")] }
      }
    });
    const { visitor, ids } = createVisitor(["g/t"]);

    expansion.expand([prefabInstance("g", "grove")], visitor);

    assert.deepEqual(ids(), ["g"]);
    assert.deepEqual([...expansion.ownActors("g")], []);
    assert.deepEqual([...expansion.sceneIds()], ["grove"]);
  });

  test("keeps an instance when its visitor refuses another actor with the same id", () => {
    const { expansion } = createExpansion({
      scenes: {
        tree: { actors: [createActorFile("trunk")] }
      }
    });
    expansion.expand([prefabInstance("a", "tree")], createVisitor().visitor);

    expansion.expand([prefabInstance("a", "gone")], createVisitor(["a"]).visitor);

    assert.deepEqual([...expansion.ownActors("a")].map(({ id }) => id), ["a/trunk"]);
    assert.deepEqual([...expansion.sceneIds()], ["tree"]);
  });

  test("stops at its own scene and at a scene being expanded, with a warning each", () => {
    const { expansion, warnings } = createExpansion({
      sceneId: "level",
      scenes: {
        level: { actors: [createActorFile("never")] },
        loop: { actors: [prefabInstance("again", "loop")] }
      }
    });
    const { visitor, ids } = createVisitor();

    expansion.expand([prefabInstance("self", "level"), prefabInstance("l", "loop")], visitor);

    assert.deepEqual(ids(), ["self", "l", "l/again"]);
    assert.strictEqual(warnings().length, 2);
  });

  test("reports only the components an override changes, nested ones included", () => {
    const { expansion } = createExpansion({
      scenes: {
        grove: { actors: [prefabInstance("t", "tree")] },
        tree: {
          actors: [createActorFile("trunk", {
            components: [
              createComponentFile("leaf", "Tag", { label: "oak" }),
              createComponentFile("bark", "Tag"),
              createComponentFile("root", "Tag")
            ]
          })]
        }
      }
    });
    expansion.expand([prefabInstance("g", "grove")], createVisitor().visitor);

    const { actors, components } = expansion.override("g", {
      components: {
        "t/leaf": { data: { label: "birch" } },
        "t/bark": { assets: { map: { id: "rough", kind: "texture" } } }
      }
    });

    assert.deepEqual(actors.map(({ id }) => id), ["g/t", "g/t/trunk"]);
    assert.deepEqual(
      components.map(({ actorId, entry, assetsChanged }) => [actorId, entry.id, assetsChanged]),
      [["g/t/trunk", "g/t/leaf", false], ["g/t/trunk", "g/t/bark", true]]
    );
    assert.deepEqual(expansion.component("g/t/leaf")?.data, { label: "birch" });
  });

  test("refreshes in place an instance whose scene keeps its structure", () => {
    const { expansion, scenes } = createExpansion({
      scenes: { tree: { actors: [createActorFile("trunk")] } }
    });
    expansion.expand([prefabInstance("a", "tree", {
      overrides: { actors: { trunk: { visible: false } } }
    })], createVisitor().visitor);

    scenes.tree = { actors: [createActorFile("trunk", { name: "Stem" })] };
    const refreshes = [...expansion.refreshScene("tree")];

    assert.deepEqual(
      refreshes.map((refresh) => refresh.kind === "changed" &&
        refresh.changes.actors.map(({ id, name, visible }) => [id, name, visible])),
      [[["a/trunk", "Stem", false]]]
    );
  });

  test("refreshes an instance only once the one before it is handled", () => {
    const { expansion, scenes } = createExpansion({
      scenes: { tree: { actors: [createActorFile("trunk")] } }
    });
    expansion.expand(
      [prefabInstance("a", "tree"), prefabInstance("b", "tree")],
      createVisitor().visitor
    );

    scenes.tree = { actors: [createActorFile("trunk", { name: "Stem" })] };
    expansion.refreshScene("tree").next();

    assert.strictEqual(expansion.actor("a/trunk")?.name, "Stem");
    assert.strictEqual(expansion.actor("b/trunk")?.name, "trunk");
  });

  test("reports only the outermost stale instance, which collapses and expands again", () => {
    const library: ScenePrefabFile = {
      actors: [createActorFile("p", {
        template: { id: "pine", scene: { id: "library", kind: "scene" } }
      })],
      templates: [pineTemplate("trunk")]
    };
    const { expansion, scenes } = createExpansion({ scenes: { library } });
    expansion.expand([prefabInstance("l", "library")], createVisitor().visitor);

    scenes.library = {
      actors: [...library.actors, createActorFile("sign")],
      templates: [pineTemplate("stem")]
    };
    const refreshes = [...expansion.refreshScene("library")];
    const collapsed = expansion.collapse("l");
    expansion.forget("l/p");
    const { visitor, ids } = createVisitor();
    expansion.expandAgain("l", visitor);

    assert.deepEqual(refreshes, [{ kind: "stale", instanceId: "l" }]);
    assert.deepEqual(collapsed, { rootIds: ["l/p"], componentIds: [] });
    assert.deepEqual(ids(), ["l/p", "l/p/stem", "l/p/cone", "l/sign"]);
  });

  test("hands the template components back when an instance expands again", () => {
    const { expansion } = createExpansion({
      templates: {
        pine: {
          id: "pine",
          name: "pine",
          components: [createComponentFile("needles", "Tag")],
          actors: [createActorFile("trunk")]
        }
      }
    });
    expansion.expand([createActorFile("a", { template: { id: "pine" } })], createVisitor().visitor);

    assert.deepEqual(expansion.collapse("a"), {
      rootIds: ["a/trunk"],
      componentIds: ["a/needles"]
    });
    const { visitor, ids, components } = createVisitor();
    expansion.expandAgain("a", visitor);

    assert.deepEqual(components, ["a:a/needles"]);
    assert.deepEqual(ids(), ["a/trunk"]);
  });
});
