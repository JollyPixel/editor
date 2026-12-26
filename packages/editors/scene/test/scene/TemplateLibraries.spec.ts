// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { placeTemplateBranch } from "#src/features/hierarchy/placeTemplateEntries.ts";
import {
  PREFAB_ICON,
  TEMPLATE_ICON
} from "#src/features/hierarchy/HierarchyRows.ts";
import { TemplateRows } from "#src/features/templates/TemplateRows.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

// CONSTANTS
const kScene = { id: "library", kind: "scene" };
const kTree = { id: "tree", scene: kScene };

function libraryScenes() {
  const library = new SceneDocument();
  library.addTemplate({ id: "tree", name: "Tree" });
  library.changeExported("tree", true);
  library.addTemplate({ id: "private", name: "Private" });
  const level = new SceneDocument();
  level.addTemplate({ id: "crate", name: "Crate" });

  return createSceneEditing(level, { scenes: { library } });
}

describe("TemplateLibraries", () => {
  test("lists and finds the scene's own templates and the shared templates of an added scene", async() => {
    const { libraries } = libraryScenes();

    libraries.add("library");
    await Promise.resolve();

    assert.deepEqual(libraries.local(), [
      { key: "crate", reference: { id: "crate" }, name: "Crate", exported: false }
    ]);
    assert.deepEqual(libraries.libraries(), [{
      scene: kScene,
      loaded: true,
      pinned: true,
      templates: [{ key: "library#tree", reference: kTree, name: "Tree", exported: true }]
    }]);
    assert.deepEqual(
      ["crate", "library#tree", "tree"].map((key) => libraries.findByKey(key)?.reference),
      [{ id: "crate" }, kTree, undefined]
    );
  });

  test("tells a missing template from one whose scene is still loading", async() => {
    const { libraries } = libraryScenes();
    const gone = { id: "gone", scene: kScene };
    assert.deepEqual(
      ["crate", "gone"].map((id) => libraries.status({ id })),
      ["found", "missing"]
    );

    libraries.add("library");
    assert.strictEqual(libraries.status(gone), "loading");
    await Promise.resolve();

    assert.deepEqual([kTree, gone].map((id) => libraries.status(id)), ["found", "missing"]);
  });

  test("keeps an added scene leased until it is removed, and lists a referenced one unpinned", async() => {
    const { document, libraries, released } = libraryScenes();
    let changes = 0;
    libraries.subscribe("change", () => changes++);

    libraries.add("library");
    libraries.add("library");
    assert.strictEqual(changes, 1);
    await Promise.resolve();
    assert.deepEqual(released, []);

    libraries.remove("library");
    await Promise.resolve();
    assert.deepEqual(released, ["library"]);

    document.addActor({ name: "Tree", template: kTree });
    libraries.add("gone");
    assert.deepEqual(
      libraries.libraries().map(({ scene, loaded, pinned, templates }) => [
        scene.id,
        loaded,
        pinned,
        templates.length
      ]),
      [["gone", false, true, 0], ["library", false, false, 1]]
    );
  });
});

describe("library templates", () => {
  async function forest() {
    const scene = libraryScenes();
    const { document, libraries } = scene;
    document.changeExported("crate", true);
    document.addActor({ name: "Crate 1", template: { id: "crate" } });
    document.addActor({ name: "Tree 1", template: kTree });
    libraries.add("library");
    await Promise.resolve();

    return scene;
  }

  test("TemplateRows counts the instances of local, then of shared templates", async() => {
    const { document, libraries } = await forest();
    const sources = { tree: document.tree, libraries, naming: { name: () => "Forest" }, renamable: true };

    const rows = TemplateRows.read(sources);

    assert.deepEqual(rows.roots, [
      {
        id: "crate",
        label: "Crate",
        icon: TEMPLATE_ICON,
        detail: "shared · 1 instance",
        renamable: true
      },
      {
        id: "library:library",
        label: "Forest",
        icon: PREFAB_ICON,
        renamable: false,
        children: [{
          id: "library#tree",
          label: "Tree",
          icon: TEMPLATE_ICON,
          detail: "1 instance",
          renamable: false
        }]
      }
    ]);
    assert.deepEqual(rows.row("library#tree"), { kind: "template", reference: kTree, local: false });
    assert.deepEqual([...rows.libraryIds()], ["library:library"]);
  });

  test("the Add menu offers local templates, then each library's in a folder of its own", async() => {
    const { libraries, assetSlots } = await forest();

    const { disabled, items } = placeTemplateBranch(libraries, assetSlots, false);

    assert.strictEqual(disabled, false);
    const [crate, separator, library] = items;
    assert.ok(crate !== "separator" && library !== "separator");
    assert.deepEqual(
      [crate.id, separator, library.label, library.items],
      ["place-template:crate", "separator", "Overworld", [{
        id: "place-template:library#tree",
        label: "Tree",
        icon: TEMPLATE_ICON,
        disabled: false
      }]]
    );
  });
});
