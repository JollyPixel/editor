// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";

describe("SelectionStore", () => {
  test("drops the actors the document removes or loses in a reset", () => {
    const document = new SceneDocument();
    const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
    const first = document.addActor({ name: "First" });
    assert.ok(first !== null);
    const second = document.addActor({ name: "Second" });
    assert.ok(second !== null);
    selection.select([first, second]);

    document.remove(first);
    assert.deepEqual(selection.ids, [second]);

    document.load({
      environment: null,
      nodes: []
    });
    assert.deepEqual(selection.ids, []);
  });

  test("toggles an actor in as the primary selection and back out", () => {
    const selection = new SelectionStore(new SceneDocument(), NO_EXPANDED_ACTORS);
    selection.select(["a"]);

    selection.toggle("b");
    assert.deepEqual(selection.ids, ["b", "a"]);

    selection.toggle("b");
    assert.deepEqual(selection.ids, ["a"]);
  });
});

describe("SelectionStore component focus", () => {
  test("selects the owner of a focused component and drops the focus on any other selection", () => {
    const document = new SceneDocument();
    const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
    const ownerId = document.addActor({
      name: "Owner",
      components: [{ id: "light", type: "Light", data: {}, assets: {} }]
    });
    assert.ok(ownerId !== null);

    selection.focus({ ownerId, componentId: "light" });
    assert.deepEqual(
      [selection.ids, selection.focused],
      [[ownerId], { ownerId, componentId: "light" }]
    );

    selection.select([ownerId]);
    assert.strictEqual(selection.focused, null);
  });

  test("keeps the focus through unrelated edits and drops it once the component is removed", () => {
    const document = new SceneDocument();
    const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
    const ownerId = document.addActor({
      name: "Owner",
      components: [{ id: "light", type: "Light", data: {}, assets: {} }]
    });
    assert.ok(ownerId !== null);
    selection.focus({ ownerId, componentId: "light" });

    document.addActor({ name: "Other" });
    assert.strictEqual(selection.focused?.componentId, "light");

    document.removeComponent("light");
    assert.deepEqual([selection.ids, selection.focused], [[ownerId], null]);
  });

  test("shows a selection and its focus, leaving out what the scene does not hold", () => {
    const document = new SceneDocument();
    const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
    const ownerId = document.addActor({
      name: "Owner",
      components: [{ id: "light", type: "Light", data: {}, assets: {} }]
    });
    assert.ok(ownerId !== null);

    selection.show(["gone", ownerId], { ownerId, componentId: "light" });
    const shown = [selection.ids, selection.focused?.componentId];
    selection.show([ownerId], { ownerId, componentId: "gone" });

    assert.deepEqual(shown, [[ownerId], "light"]);
    assert.deepEqual([selection.ids, selection.focused], [[ownerId], null]);
  });
});
