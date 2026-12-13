// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { TemplateRows } from "../../src/features/templates/TemplateRows.ts";
import { TemplateLibraries } from "../../src/scene/TemplateLibraries.ts";
import { createPrefabScenes } from "../helpers/prefabScenes.ts";

// CONSTANTS
const kLibraryScene = { id: "library", kind: "scene" };

describe("TemplateRows", () => {
  test("lists local templates with their instance count, then each library's shared templates", async() => {
    const library = new SceneDocument();
    const treeId = library.addTemplate({ name: "Tree" });
    assert.ok(treeId !== null);
    library.changeExported(treeId, true);
    const level = new SceneDocument();
    const crateId = level.addTemplate({ name: "Crate" });
    assert.ok(crateId !== null);
    level.changeExported(crateId, true);
    level.addActor({ name: "Crate 1", template: { id: crateId } });
    level.addActor({ name: "Tree 1", template: { id: treeId, scene: kLibraryScene } });
    const libraries = new TemplateLibraries({
      document: level,
      prefabs: createPrefabScenes({ library }).scenes
    });
    libraries.add("library");
    await Promise.resolve();

    const rows = TemplateRows.read({
      tree: level.tree,
      libraries,
      naming: { name: () => "Forest" },
      renamable: true
    });

    const [crate, forest] = rows.roots;
    assert.deepEqual(
      [crate.id, crate.label, crate.detail, crate.renamable],
      [crateId, "Crate", "shared · 1 instance", true]
    );
    assert.deepEqual([forest.label, forest.renamable], ["Forest", false]);
    assert.deepEqual(
      forest.children?.map(({ id, detail }) => [id, detail]),
      [[`library#${treeId}`, "1 instance"]]
    );
    assert.deepEqual(rows.row(`library#${treeId}`), {
      kind: "template",
      reference: { id: treeId, scene: kLibraryScene },
      local: false
    });
    assert.deepEqual([...rows.libraryIds()], [forest.id]);
  });
});
