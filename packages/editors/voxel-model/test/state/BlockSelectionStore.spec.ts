// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockSelectionStore } from "#src/state/index.ts";

describe("BlockSelectionStore", () => {
  test("emits every selection, even unchanged, but a hover only when it changes", () => {
    const store = new BlockSelectionStore();
    const events: (string | null)[][] = [];
    store.on("select", (uuid) => events.push(["select", uuid]));
    store.on("hover", (uuid) => events.push(["hover", uuid]));

    for (const uuid of ["a", "a", null]) {
      store.select(uuid);
      store.hover(uuid);
      assert.deepEqual([store.selected, store.hovered], [uuid, uuid]);
    }

    assert.deepEqual(events, [
      ["select", "a"],
      ["hover", "a"],
      ["select", "a"],
      ["select", null],
      ["hover", null]
    ]);
  });

  test("emits an emphasized group without repeats, and an empty one only to clear it", () => {
    const store = new BlockSelectionStore();
    const emitted: string[][] = [];
    store.on("emphasize", (uuids) => emitted.push([...uuids]));

    store.emphasize([]);
    store.emphasize(["a", "b", "a"]);
    store.emphasize([]);
    store.emphasize([]);

    assert.deepEqual(emitted, [["a", "b"], []]);
    assert.deepEqual(store.emphasized, []);
  });

  test("forgets only the marks that point at the forgotten id", () => {
    const store = new BlockSelectionStore();
    store.select("a");
    store.hover("b");
    store.emphasize(["a", "c"]);

    store.forget("a");
    assert.deepEqual([store.selected, store.hovered, store.emphasized], [null, "b", ["c"]]);
    store.forget("b");
    assert.equal(store.hovered, null);
  });
});
