// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { SHADER_PREVIEW_PREFERENCES } from "#src/preferences.ts";
import {
  SHADER_PREVIEW_MEMORY_CAPACITY,
  ShaderPreviewMemory
} from "#src/panes/shader/ShaderPreviewMemory.ts";
import { ShaderPreviewSetup } from "#src/panes/shader/ShaderPreviewSetup.ts";

// CONSTANTS
const kTorus = new ShaderPreviewSetup({
  geometry: "torus",
  size: 4
});

function storedAssetIds(
  preferences: Preferences
): string[] {
  return Object.keys(preferences.values(SHADER_PREVIEW_PREFERENCES).assets);
}

describe("ShaderPreviewMemory", () => {
  test("recalls the default for a shader it never saw", () => {
    const memory = new ShaderPreviewMemory({
      preferences: new Preferences(),
      assetId: "water"
    });

    assert.equal(memory.recall(), ShaderPreviewSetup.default);
  });

  test("recalls each shader's own setup", () => {
    const preferences = new Preferences();
    const water = new ShaderPreviewMemory({ preferences, assetId: "water" });
    const lava = new ShaderPreviewMemory({ preferences, assetId: "lava" });

    water.remember(kTorus);

    assert.ok(water.recall().equals(kTorus));
    assert.equal(lava.recall(), ShaderPreviewSetup.default);
  });

  test("writes through the preferences", () => {
    const changes: string[] = [];
    const preferences = new Preferences({
      write: (change) => {
        changes.push(change.scope);
      }
    });

    new ShaderPreviewMemory({ preferences, assetId: "water" }).remember(kTorus);

    assert.deepEqual(changes, ["shader-preview"]);
  });

  test("recalls a setup written by another tab", () => {
    const preferences = new Preferences();
    preferences.receive("shader-preview", {
      assets: {
        water: JSON.stringify(kTorus)
      }
    });

    const memory = new ShaderPreviewMemory({ preferences, assetId: "water" });

    assert.ok(memory.recall().equals(kTorus));
  });

  test("forgets a shader set back to the default", () => {
    const preferences = new Preferences();
    const memory = new ShaderPreviewMemory({ preferences, assetId: "water" });

    memory.remember(kTorus);
    memory.remember(ShaderPreviewSetup.default);

    assert.deepEqual(storedAssetIds(preferences), []);
  });

  test("keeps only the most recently changed shaders", () => {
    const preferences = new Preferences();
    for (let index = 0; index <= SHADER_PREVIEW_MEMORY_CAPACITY; index++) {
      new ShaderPreviewMemory({ preferences, assetId: `shader-${index}` }).remember(kTorus);
    }
    new ShaderPreviewMemory({ preferences, assetId: "shader-1" }).remember(kTorus.rescale(2));

    const assetIds = storedAssetIds(preferences);
    assert.equal(assetIds.length, SHADER_PREVIEW_MEMORY_CAPACITY);
    assert.ok(!assetIds.includes("shader-0"));
    assert.equal(assetIds.at(-1), "shader-1");
  });
});
