// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { VOXEL_MODEL_PREFERENCES } from "#src/preferences.ts";
import { ViewSettingsStore } from "#src/state/index.ts";

describe("ViewSettingsStore", () => {
  test("starts from the defaults without stored settings", () => {
    const store = new ViewSettingsStore(new Preferences());

    assert.deepEqual(store.settings, {
      lighting: "studio",
      keyLight: "front-right",
      reflections: true,
      shadows: false,
      glow: true,
      grid: true,
      highlights: true
    });
  });

  test("writes and emits an update once, unless it changes nothing or is not a view setting", () => {
    let writes = 0;
    const preferences = new Preferences({ write: () => writes++ });
    const store = new ViewSettingsStore(preferences);
    const emitted: string[] = [];
    store.on("change", ({ lighting, keyLight }) => emitted.push(`${lighting} ${keyLight}`));

    store.update({ lighting: "night", keyLight: "top" });
    store.update({ keyLight: "top" });
    store.update({ keyLight: "top", lighting: "night" });
    assert.equal(writes, 1);
    preferences.update(VOXEL_MODEL_PREFERENCES, { snap: false });

    assert.deepEqual(emitted, ["night top"]);
    assert.deepEqual(preferences.overrides("voxel-model"), {
      lighting: "night",
      keyLight: "top",
      snap: false
    });
    assert.equal("snap" in store.settings, false);
  });

  test("follows the settings from now until unsubscribed", () => {
    const preferences = new Preferences();
    const store = new ViewSettingsStore(preferences);
    const lightings: string[] = [];
    const unfollow = store.follow((settings) => lightings.push(settings.lighting));

    store.update({ lighting: "flat" });
    preferences.receive("voxel-model", { lighting: "day" });
    unfollow();
    store.update({ lighting: "night" });

    assert.deepEqual(lightings, ["studio", "flat", "day"]);
  });
});
