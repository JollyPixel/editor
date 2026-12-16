// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  BrowserState,
  COLLAPSED_FOLDERS_STORAGE_KEY
} from "../../src/browser/BrowserState.ts";

describe("BrowserState.collapsedFolders", () => {
  test("reads back the folders another state saved", () => {
    const storage = new MemoryStorageAdapter();

    new BrowserState(storage).collapsedFolders = new Set(["maps"]);

    assert.deepEqual(
      new BrowserState(storage).collapsedFolders,
      new Set(["maps"])
    );
  });

  test("is empty when nothing readable is stored", () => {
    for (const text of [null, "{", "{\"maps\":true}", "[1]"]) {
      const storage = new MemoryStorageAdapter();
      if (text !== null) {
        storage.set(COLLAPSED_FOLDERS_STORAGE_KEY, text);
      }

      assert.equal(new BrowserState(storage).collapsedFolders.size, 0);
    }
  });
});
