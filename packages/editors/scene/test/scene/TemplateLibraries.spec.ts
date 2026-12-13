// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  SceneDocument,
  TemplateReference
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { TemplateLibraries } from "../../src/scene/TemplateLibraries.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";

// CONSTANTS
const kLibraryScene = { id: "library", kind: "scene" };

function libraryScenes() {
  const library = new SceneDocument();
  const treeId = library.addTemplate({ name: "Tree" });
  assert.ok(treeId !== null);
  library.changeExported(treeId, true);
  library.addTemplate({ name: "Private" });
  const level = new SceneDocument();
  const crateId = level.addTemplate({ name: "Crate" });
  assert.ok(crateId !== null);
  const prefabs = createPrefabScenes({ library });
  const libraries = new TemplateLibraries({ document: level, prefabs: prefabs.scenes });

  return { library, level, treeId, crateId, libraries, ...prefabs };
}

describe("TemplateLibraries", () => {
  test("lists the scene's own templates and the shared templates of an added scene", async() => {
    const { treeId, crateId, libraries } = libraryScenes();

    libraries.add("library");
    await Promise.resolve();

    assert.deepEqual(libraries.local(), [{
      key: new TemplateReference(crateId).key,
      reference: { id: crateId },
      name: "Crate",
      exported: false
    }]);
    assert.deepEqual(libraries.libraries(), [{
      scene: kLibraryScene,
      loaded: true,
      pinned: true,
      templates: [{
        key: new TemplateReference(treeId, "library").key,
        reference: { id: treeId, scene: kLibraryScene },
        name: "Tree",
        exported: true
      }]
    }]);
  });

  test("finds a listed template by its key", async() => {
    const { treeId, crateId, libraries } = libraryScenes();
    libraries.add("library");
    await Promise.resolve();

    assert.deepEqual(libraries.findByKey(new TemplateReference(crateId).key)?.reference, { id: crateId });
    assert.deepEqual(
      libraries.findByKey(new TemplateReference(treeId, "library").key)?.reference,
      { id: treeId, scene: kLibraryScene }
    );
    assert.strictEqual(libraries.findByKey(new TemplateReference(treeId).key), null);
  });

  test("lists a scene its instances reference without pinning it", () => {
    const { level, treeId, libraries } = libraryScenes();
    level.addActor({ name: "Tree", template: { id: treeId, scene: kLibraryScene } });

    assert.deepEqual(
      libraries.libraries().map(({ scene, pinned }) => [scene.id, pinned]),
      [["library", false]]
    );
  });

  test("tells a missing template from one whose scene is still loading", async() => {
    const { treeId, crateId, libraries } = libraryScenes();
    const remote = { id: treeId, scene: kLibraryScene };

    assert.strictEqual(libraries.status({ id: crateId }), "found");
    assert.strictEqual(libraries.status({ id: "gone" }), "missing");

    libraries.add("library");
    assert.strictEqual(libraries.status({ id: "gone", scene: kLibraryScene }), "loading");
    await Promise.resolve();

    assert.strictEqual(libraries.status(remote), "found");
    assert.strictEqual(libraries.status({ id: "gone", scene: kLibraryScene }), "missing");
  });

  test("keeps an added scene leased until it is removed", async() => {
    const { libraries, released } = libraryScenes();

    libraries.add("library");
    await Promise.resolve();
    assert.deepEqual(released, []);

    libraries.remove("library");
    await Promise.resolve();
    assert.deepEqual(released, ["library"]);
  });
});
