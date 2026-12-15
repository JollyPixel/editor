// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { type PreferenceChange, Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { VOXEL_MODEL_PREFERENCES } from "#src/preferences.ts";
import {
  ViewSettingsStore,
  type ViewSettings
} from "#src/state/index.ts";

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

  test("writes an update to the preferences and emits it once", () => {
    const preferences = new Preferences();
    const store = new ViewSettingsStore(preferences);
    const emitted: ViewSettings[] = [];
    store.on("change", (settings) => emitted.push(settings));

    store.update({ lighting: "night", keyLight: "top" });

    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].lighting, "night");
    assert.deepEqual(preferences.overrides("voxel-model"), {
      lighting: "night",
      keyLight: "top"
    });
  });

  test("neither writes nor emits a patch that changes nothing", () => {
    const writes: PreferenceChange[] = [];
    const store = new ViewSettingsStore(new Preferences({
      write: (change) => writes.push(change)
    }));
    let emitted = 0;
    store.on("change", () => emitted++);

    store.update({ keyLight: "top" });
    store.update({ keyLight: "top" });
    store.update({ keyLight: "top", lighting: "studio" });
    store.update({ keyLight: "front-left" });

    assert.equal(writes.length, 2);
    assert.equal(emitted, 2);
  });

  test("ignores the snapping preferences of the same scope", () => {
    const preferences = new Preferences();
    const store = new ViewSettingsStore(preferences);
    let emitted = 0;
    store.on("change", () => emitted++);

    preferences.update(VOXEL_MODEL_PREFERENCES, { snap: false, snapMove: 1 });

    assert.equal(emitted, 0);
    assert.equal("snapMove" in store.settings, false);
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
