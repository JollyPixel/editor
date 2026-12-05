// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneDocument } from "#src/model/SceneDocument.ts";
import { snapshot } from "../../helpers/scene.ts";
import { templatedActors } from "../../helpers/templates.ts";

describe("SceneFootprint.templateIds", () => {
  function changedTemplates(
    edit: (document: SceneDocument) => void
  ): string[] {
    const document = new SceneDocument();
    document.load(snapshot(templatedActors()));
    const templateIds: string[] = [];
    document.on("change", (change) => {
      templateIds.push(...change.image.footprint.templateIds(document.tree));
    });
    edit(document);

    return templateIds;
  }

  test("names the template of an actor a change edits inside it", () => {
    assert.deepEqual(changedTemplates((document) => document.rename("cone", "Tip")), ["T"]);
  });

  test("names the template an actor is added to", () => {
    assert.deepEqual(
      changedTemplates((document) => document.addActor({ name: "Leaf", parentId: "trunk" })),
      ["T"]
    );
  });

  test("names a removed template", () => {
    assert.deepEqual(changedTemplates((document) => document.remove("U")), ["U"]);
  });

  test("names no template for a change outside the templates", () => {
    assert.deepEqual(changedTemplates((document) => document.rename("A", "B")), []);
  });
});
