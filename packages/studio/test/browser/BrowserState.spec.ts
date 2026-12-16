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
import { TextZoom } from "../../src/shell/TextZoom.ts";

describe("BrowserState text zooms", () => {
  test("reads back the zooms another state saved, each page keeping its own", () => {
    const storage = new MemoryStorageAdapter();
    assert.equal(new BrowserState(storage).docsZoom.percent, 100);
    assert.equal(new BrowserState(storage).readmeZoom.percent, 100);

    new BrowserState(storage).docsZoom = TextZoom.parse("130");
    new BrowserState(storage).readmeZoom = TextZoom.parse("80");

    assert.equal(new BrowserState(storage).docsZoom.percent, 130);
    assert.equal(new BrowserState(storage).readmeZoom.percent, 80);
  });
});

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
