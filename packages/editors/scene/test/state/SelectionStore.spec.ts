// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { SelectionStore } from "#src/state/SelectionStore.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";
import { component } from "../helpers/levels.ts";

// CONSTANTS
const kLight = { ownerId: "lamp", componentId: "light" };

function createSelection() {
  const document = new SceneDocument();
  document.addActor({ id: "lamp", name: "Lamp", components: [component("light", "Light")] });
  document.addActor({ id: "crate", name: "Crate" });

  return {
    document,
    selection: new SelectionStore(document, NO_EXPANDED_ACTORS)
  };
}

describe("SelectionStore", () => {
  test("drops the actors the document removes or loses in a reset, until disposed", () => {
    const { document, selection } = createSelection();
    selection.select(["lamp", "crate"]);

    document.remove("lamp");
    assert.deepEqual(selection.ids, ["crate"]);

    document.load({ environment: null, nodes: [] });
    assert.deepEqual(selection.ids, []);

    document.addActor({ id: "lamp", name: "Lamp" });
    selection.select(["lamp"]);
    selection.dispose();
    document.remove("lamp");
    assert.deepEqual(selection.ids, ["lamp"]);
  });

  test("toggles an actor in as the primary selection and back out", () => {
    const { selection } = createSelection();
    selection.select(["lamp"]);

    selection.toggle("crate");
    assert.deepEqual([selection.ids, selection.primary], [["crate", "lamp"], "crate"]);

    selection.toggle("crate");
    assert.deepEqual(selection.ids, ["lamp"]);
  });

  test("selects the owner of a focused component and keeps the focus through unrelated edits only", () => {
    const { document, selection } = createSelection();

    selection.focus(kLight);
    document.addActor({ name: "Other" });
    assert.deepEqual([selection.ids, selection.focused], [["lamp"], kLight]);

    selection.select(["lamp"]);
    assert.strictEqual(selection.focused, null);

    selection.focus(kLight);
    document.removeComponent("light");
    assert.deepEqual([selection.ids, selection.focused], [["lamp"], null]);
  });

  test("shows a selection and its focus, leaving out what the scene does not hold", () => {
    const { selection } = createSelection();

    selection.show(["gone", "lamp"], kLight);
    assert.deepEqual([selection.ids, selection.focused], [["lamp"], kLight]);

    for (const lost of [{ ...kLight, componentId: "gone" }, { ...kLight, ownerId: "crate" }]) {
      selection.show(["lamp"], lost);
      assert.deepEqual([selection.ids, selection.focused], [["lamp"], null]);
    }
  });
});
