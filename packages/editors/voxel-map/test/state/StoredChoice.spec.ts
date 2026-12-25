// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { TemplatePreviewStore } from "../../src/state/TemplatePreviewStore.ts";
import { UvSyncStore } from "../../src/state/UvSyncStore.ts";

// CONSTANTS
const kKey = "voxel-map:template-preview";

describe("StoredChoice", () => {
  test("falls back for a missing or unknown stored value", () => {
    const storage = new MemoryStorageAdapter();
    assert.equal(new TemplatePreviewStore(storage).value, "enabled");

    storage.set(kKey, "maybe");
    assert.equal(new TemplatePreviewStore(storage).value, "enabled");
  });

  test("saves a change and announces it once", () => {
    const storage = new MemoryStorageAdapter();
    const choice = new TemplatePreviewStore(storage);
    const changes: string[] = [];
    choice.subscribe("change", (value) => changes.push(value));

    choice.value = "disabled";
    choice.value = "disabled";

    assert.deepEqual(changes, ["disabled"]);
    assert.equal(storage.get(kKey), "disabled");
    assert.equal(new TemplatePreviewStore(storage).value, "disabled");
  });
});

describe("UvSyncStore", () => {
  test("writes the blocks on commit by default", () => {
    assert.equal(new UvSyncStore(new Preferences()).value, "commit");
  });
});
