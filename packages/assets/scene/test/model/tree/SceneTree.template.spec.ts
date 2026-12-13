// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  sceneAssetReferences,
  SceneTransform
} from "#src/index.ts";
import { sceneGameFile } from "#src/asset/sceneFile.ts";
import { sceneNodeSchema } from "#src/model/SceneCommand.schema.ts";
import type { SceneCommand } from "#src/model/types.ts";
import {
  actor,
  component,
  loadedTree
} from "../../helpers/scene.ts";
import {
  LIBRARY_SCENE,
  lightedTemplate,
  templatedActors
} from "../../helpers/templates.ts";

// CONSTANTS
const kTransform = SceneTransform.create();

describe("SceneTree.accepts templates", () => {
  const cases: [string, SceneCommand, boolean][] = [
    ["a template at the root", {
      action: "node-added",
      nodes: [lightedTemplate("N")]
    }, true],
    ["an actor in a template", {
      action: "node-added",
      nodes: [actor("N", { parentId: "trunk" })]
    }, true],
    ["an instance of a template inside that template", {
      action: "node-added",
      nodes: [actor("N", { parentId: "cone", template: { id: "T" } })]
    }, false],
    ["an instance of a template inside another template", {
      action: "node-added",
      nodes: [actor("N", { parentId: "U", template: { id: "T" } })]
    }, true],
    ["an instance with both a prefab and a template", {
      action: "node-added",
      nodes: [actor("N", { prefab: LIBRARY_SCENE, template: { id: "T" } })]
    }, false],
    ["an instance of a template in its own scene by asset id", {
      action: "node-added",
      nodes: [actor("N", { template: { id: "T", scene: { id: "level", kind: "scene" } } })]
    }, false],
    ["an instance of a template in an asset that is not a scene", {
      action: "node-added",
      nodes: [actor("N", { template: { id: "T", scene: { id: "env", kind: "environment" } } })]
    }, false],
    ["a child of a template instance", {
      action: "node-added",
      nodes: [actor("N", { parentId: "I" })]
    }, true],
    ["a component on a template instance", {
      action: "component-added",
      actorId: "I",
      component: component("own")
    }, true],
    ["a component on a template", {
      action: "component-added",
      actorId: "T",
      component: component("own")
    }, true],
    ["a transform of a template", {
      action: "actor-transformed",
      id: "T",
      transform: { position: { x: 1, y: 0, z: 0 } }
    }, false],
    ["a transform of an actor in a template", {
      action: "actor-transformed",
      id: "trunk",
      transform: { position: { x: 1, y: 0, z: 0 } }
    }, true],
    ["a template moved under an actor", {
      action: "node-moved",
      id: "T",
      parentId: "A",
      transform: kTransform
    }, false],
    ["a template moved among the roots", {
      action: "node-moved",
      id: "U",
      parentId: null,
      transform: kTransform,
      beforeId: "T"
    }, true],
    ["an actor moved into a template", {
      action: "node-moved",
      id: "A",
      parentId: "trunk",
      transform: kTransform
    }, false],
    ["an actor moved out of a template", {
      action: "node-moved",
      id: "cone",
      parentId: null,
      transform: kTransform
    }, false],
    ["an actor moved inside its template", {
      action: "node-moved",
      id: "cone",
      parentId: "T",
      transform: kTransform
    }, true],
    ["an override on a template instance", {
      action: "actor-overridden",
      id: "I",
      path: "trunk",
      set: { name: "Stem" }
    }, true],
    ["sharing a template", {
      action: "template-exported",
      id: "T",
      exported: true
    }, true],
    ["sharing an actor", {
      action: "template-exported",
      id: "A",
      exported: true
    }, false]
  ];

  for (const [name, command, expected] of cases) {
    test(`${expected ? "accepts" : "refuses"} ${name}`, () => {
      assert.equal(
        loadedTree(templatedActors(), { sceneId: "level" }).accepts(command),
        expected
      );
    });
  }

  test("refuses an actor moved into a template it holds an instance of", () => {
    const tree = loadedTree([
      ...templatedActors(),
      actor("G"),
      actor("J", { parentId: "G", template: { id: "U" } })
    ]);

    assert.equal(tree.accepts({
      action: "node-moved",
      id: "G",
      parentId: "U",
      transform: kTransform
    }), false);
  });
});

describe("sceneNodeSchema templates", () => {
  const cases: [string, unknown][] = [
    ["a template under an actor", { ...lightedTemplate("N"), parentId: "A" }],
    ["a template with a prefab", { ...lightedTemplate("N"), prefab: LIBRARY_SCENE }],
    ["a template instance of a template", { ...lightedTemplate("N"), template: { id: "T" } }],
    ["an exported actor", { ...actor("N"), exported: true }]
  ];

  for (const [name, node] of cases) {
    test(`refuses ${name}`, () => {
      assert.equal(sceneNodeSchema.safeParse(node).success, false);
    });
  }

  test("parses an exported template", () => {
    assert.equal(sceneNodeSchema.safeParse({ ...lightedTemplate("N"), exported: true }).success, true);
  });
});

describe("SceneTree templates", () => {
  test("lists the templates, the template of each node and each scope", () => {
    const tree = loadedTree(templatedActors());

    assert.deepEqual(Array.from(tree.templates(), ({ id }) => id), ["T", "U"]);
    assert.equal(tree.template("T")?.name, "T");
    assert.equal(tree.template("A"), undefined);
    assert.equal(tree.findTemplateId("cone"), "T");
    assert.equal(tree.findTemplateId("F"), "T");
    assert.equal(tree.findTemplateId("T"), "T");
    assert.equal(tree.findTemplateId("A"), null);
    assert.equal(tree.findTemplateId(null), null);
    assert.deepEqual(Array.from(tree.scopedActors(null), ({ id }) => id), ["A", "I", "R"]);
    assert.deepEqual(Array.from(tree.scopedNodes("T"), ({ id }) => id), ["T", "trunk", "F", "cone"]);
    assert.deepEqual(Array.from(tree.scopedNodes("missing"), ({ id }) => id), []);
    assert.equal(tree.canTransform("T"), false);
    assert.equal(tree.canTransform("trunk"), true);
  });

  test("writes the templates in the game file only when the scene has some", () => {
    assert.deepEqual(
      sceneGameFile(loadedTree(templatedActors())).templates?.map(({ id }) => id),
      ["T", "U"]
    );
    assert.equal("templates" in sceneGameFile(loadedTree([actor("A")])), false);
  });

  test("shares a template and reverts the change", () => {
    const tree = loadedTree(templatedActors());

    tree.apply({ action: "template-exported", id: "T", exported: true });
    assert.equal(tree.template("T")?.exported, true);

    tree.apply({ action: "template-exported", id: "T", exported: false });
    const templateT = tree.template("T");
    assert.ok(templateT);
    assert.equal("exported" in templateT, false);
  });

  test("depends on the scenes its instances take templates from and rebinds them", () => {
    const tree = loadedTree(templatedActors());

    assert.ok(sceneAssetReferences(tree).some(({ id }) => id === "library"));

    tree.rebind(new Map([["library", "library-2"]]));

    assert.deepEqual(tree.actor("R")?.template, {
      id: "rock",
      scene: { id: "library-2", kind: "scene" }
    });
  });

  test("reaches the override paths of a template instance", () => {
    const tree = loadedTree([
      ...templatedActors(),
      actor("J", { parentId: "U", template: { id: "T" } })
    ]);

    assert.equal(tree.reaches("actors", "J/trunk"), true);
    assert.equal(tree.reaches("components", "trunk"), false);
    assert.equal(tree.reaches("components", "bark"), true);
  });
});
