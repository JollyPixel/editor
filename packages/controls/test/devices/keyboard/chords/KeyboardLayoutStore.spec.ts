// Import Node.js Dependencies
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  KeyboardLayoutStore,
  loadKeyboardLayout
} from "../../../../src/index.ts";
import * as mocks from "../../../mocks/index.ts";
import {
  stubGlobal,
  stubKeyboardLayout
} from "../../../helpers/globals.ts";

function createStore() {
  const store = new KeyboardLayoutStore();
  const layouts: unknown[] = [];
  store.subscribe("change", (layout) => layouts.push(layout && [...layout]));

  return {
    store,
    layouts
  };
}

describe("Controls.loadKeyboardLayout", () => {
  test("returns a copy of the navigator layout map", async(t) => {
    const source = new Map([["KeyQ", "a"]]);
    stubGlobal(t, "navigator", { keyboard: { getLayoutMap: async() => source } });

    const layout = await loadKeyboardLayout();

    assert.deepEqual(layout, source);
    assert.notEqual(layout, source);
  });

  test("returns null when the API is missing or refused", async(t) => {
    stubGlobal(t, "navigator", {});
    assert.equal(await loadKeyboardLayout(), null);

    stubGlobal(t, "navigator", {
      keyboard: {
        getLayoutMap: () => Promise.reject(new DOMException("blocked", "SecurityError"))
      }
    });
    assert.equal(await loadKeyboardLayout(), null);
  });
});

describe("Controls.KeyboardLayoutStore", () => {
  test("formats on QWERTY until a layout loads, and emits only when it changes", async(t) => {
    const { store, layouts } = createStore();
    const steps: Array<Array<[string, string]>> = [
      [["KeyQ", "a"]],
      [["KeyQ", "a"]],
      [["KeyQ", "q"]],
      [["KeyQ", "q"], ["KeyW", "z"]]
    ];
    assert.equal(store.format("KeyQ"), "Q");
    for (const entries of steps) {
      stubKeyboardLayout(t, entries);
      await store.refresh();
      assert.equal(store.format("KeyQ"), entries[0][1].toUpperCase());
    }
    assert.deepEqual(layouts, [steps[0], steps[2], steps[3]]);

    stubGlobal(t, "navigator", {});
    await store.refresh();
    await store.refresh();
    assert.deepEqual(layouts.slice(3), [null]);
  });

  test("watch() loads now and again on focus until released", async(t) => {
    const { store, layouts } = createStore();
    const target = new mocks.EventTargetAdapter();
    async function focusWith(printed: string) {
      stubKeyboardLayout(t, [["KeyQ", printed]]);
      target.dispatch("focus", {});
      await setImmediate();
    }

    stubKeyboardLayout(t, [["KeyQ", "a"]]);
    const release = store.watch(target);
    await setImmediate();
    assert.deepEqual(layouts, [[["KeyQ", "a"]]]);
    await focusWith("q");
    release();
    await focusWith("a");

    assert.deepEqual(layouts, [[["KeyQ", "a"]], [["KeyQ", "q"]]]);
  });
});
