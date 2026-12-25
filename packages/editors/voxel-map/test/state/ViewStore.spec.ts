// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { ViewSettings } from "../../src/state/ViewSettings.ts";
import { ViewStore } from "../../src/state/ViewStore.ts";

function setup() {
  const preferences = new Preferences();
  const store = new ViewStore(preferences);
  const seen: ViewSettings[] = [];
  store.on("change", (settings) => seen.push(settings));

  return {
    preferences,
    store,
    seen
  };
}

describe("ViewStore", () => {
  test("starts with every effect off but block light, glow and grid", () => {
    assert.deepEqual(setup().store.settings.toJSON(), {
      lighting: "studio",
      reflections: false,
      ambientOcclusion: false,
      shadows: false,
      blockLight: true,
      glow: true,
      grid: true,
      inspector: "off",
      chunkBounds: false
    });
  });

  test("writes an update to the preferences and emits the new settings once", () => {
    const { preferences, store, seen } = setup();

    store.update({ reflections: true });
    store.update({ reflections: true });

    assert.deepEqual(seen.map(({ reflections }) => reflections), [true]);
    assert.deepEqual(preferences.overrides("voxel-map"), {
      reflections: true
    });
  });

  test("follows its preferences changed elsewhere, such as the Settings tab", () => {
    const { preferences, store, seen } = setup();

    preferences.receive("voxel-map", { lighting: "night", uvSync: "live" });
    preferences.receive("voxel-map", { lighting: "night" });
    assert.equal(store.settings.lighting, "night");
    preferences.receive("voxel-map", {});

    assert.deepEqual(seen.map(({ lighting }) => lighting), ["night", "studio"]);
  });
});

describe("ViewSettings", () => {
  test("compares by value", () => {
    const shaded = new ViewSettings({
      ...ViewSettings.DEFAULT.toJSON(),
      shadows: true
    });

    assert.equal(shaded.equals(ViewSettings.DEFAULT), false);
    assert.equal(shaded.equals(new ViewSettings(shaded.toJSON())), true);
  });
});
