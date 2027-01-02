// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createHierarchy,
  MAP_ROW
} from "../helpers/hierarchy/hierarchyController.ts";

function clipboardHierarchy() {
  const clip = { text: "", blocked: false };
  const hierarchy = createHierarchy({
    system: {
      readText: () => (clip.blocked ? Promise.reject(new Error("denied")) : Promise.resolve(clip.text)),
      writeText: async(text) => {
        clip.text = text;
      }
    }
  });
  hierarchy.document.addActor({ id: "crab", name: "Crab", parentId: "island" });

  return { ...hierarchy, clip };
}

describe("HierarchyController clipboard", () => {
  test("copies a row and pastes it at the root from the background menu", async() => {
    const { document, selection, menuItem, run } = clipboardHierarchy();
    assert.equal(menuItem("crab", "copy")?.disabled, false);

    await run("crab", "copy");
    await run(null, "paste");

    const copy = document.tree.actor(selection.ids[0]);
    assert.deepEqual([copy?.name, copy?.parentId], ["Crab", null]);
  });

  test("keeps the selection when the background menu pastes nothing", async() => {
    const { selection, run, clip, logged } = clipboardHierarchy();
    selection.select(["crab"]);

    clip.text = "hello";
    await run(null, "paste");
    clip.blocked = true;
    await run(null, "paste");

    assert.deepEqual(selection.ids, ["crab"]);
    assert.equal(logged.length, 2);
  });

  test("pastes a component on the selected actor from the background menu", async() => {
    const { document, selection, run } = clipboardHierarchy();
    await run(MAP_ROW, "copy");
    selection.select(["crab"]);

    await run(null, "paste");

    assert.equal(document.tree.actor("crab")?.components.length, 1);
  });

  test("pastes beside the row whose menu was open, even if the selection changes meanwhile", async() => {
    const { document, selection, run } = clipboardHierarchy();
    await run("crab", "copy");

    const pasting = run("crab", "paste");
    selection.select(["island"]);
    await pasting;

    assert.equal(document.tree.actor(selection.ids[0])?.parentId, "island");
  });
});
