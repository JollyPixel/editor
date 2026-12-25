// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TabStore } from "#src/state/index.ts";

test("TabStore emits a tab once and leaves transforms out of the material tab only", () => {
  const store = new TabStore();
  const changes: [string, boolean][] = [];
  store.on("change", (tab) => changes.push([tab, store.transforming]));

  assert.deepEqual([store.active, store.transforming], ["texture", true]);
  for (const tab of ["texture", "material", "material", "animate"] as const) {
    store.activate(tab);
  }

  assert.deepEqual(changes, [["material", false], ["animate", true]]);
});
