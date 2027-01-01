// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Preferences,
  defineKeyBindings
} from "@jolly-pixel/preferences";
import type { ColorPickerPreferenceSource } from "@jolly-pixel/ui";
import { PeopleFilter } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import {
  CAMERA_PREFERENCES,
  COLOR_PICKER_PREFERENCES,
  LANTERN_PREFERENCES,
  LOCAL_PREFERENCES_KEY_PREFIX,
  LocalPreferences,
  PEOPLE_PREFERENCES,
  PreferenceStorage,
  RUNTIME_PREFERENCES,
  followKeyBindings,
  followPeoplePreferences
} from "#src/index.ts";
import {
  followColorPickerPreferences
} from "#src/preferences/adapters/followColorPickerPreferences.ts";
import { stubProperty } from "../helpers/stub.ts";

// CONSTANTS
const kCameraKey = `${LOCAL_PREFERENCES_KEY_PREFIX}camera`;
const kKeys = defineKeyBindings({
  name: "keys",
  label: "Keys",
  defaults: {
    rotate: "r",
    flip: "h"
  },
  actions: {
    rotate: {
      label: "Rotate"
    },
    flip: {
      label: "Flip"
    }
  }
});

describe("LocalPreferences", () => {
  test("stores overrides, reads them back in another page and follows other tabs", (t) => {
    t.after(() => localStorage.clear());
    using first = new LocalPreferences();
    first.preferences.assign(CAMERA_PREFERENCES, "invertY", true);
    using second = new LocalPreferences({ storage: localStorage });
    assert.equal(second.preferences.values(CAMERA_PREFERENCES).invertY, true);

    second.preferences.reset(CAMERA_PREFERENCES);
    assert.equal(localStorage.getItem(kCameraKey), null);

    for (const [key, storageArea, expected] of [
      ["camera", localStorage, true],
      [kCameraKey, sessionStorage, true],
      [kCameraKey, localStorage, false]
    ] as const) {
      window.dispatchEvent(new window.StorageEvent("storage", {
        key,
        newValue: "{}",
        storageArea
      }));
      assert.equal(first.preferences.values(CAMERA_PREFERENCES).invertY, expected, key);
    }
  });

  test("keeps the preferences in memory without a storage", (t) => {
    t.after(stubProperty(globalThis, "localStorage", undefined));
    using local = new LocalPreferences();
    local.preferences.assign(CAMERA_PREFERENCES, "invertY", true);

    assert.equal(local.preferences.values(CAMERA_PREFERENCES).invertY, true);
  });
});

describe("PreferenceStorage", () => {
  test("keeps each key as an entry of one preference field", () => {
    const preferences = new Preferences();
    const storage = new PreferenceStorage(preferences, LANTERN_PREFERENCES, "seen");

    storage.set("basics", "2");
    storage.set("blocks", "1");
    assert.equal(storage.get("basics"), "2");
    assert.equal(storage.get("missing"), null);
    assert.deepEqual(preferences.overrides("lantern"), {
      seen: {
        basics: "2",
        blocks: "1"
      }
    });

    preferences.reset(LANTERN_PREFERENCES);
    assert.equal(storage.get("basics"), null);
    assert.throws(() => new PreferenceStorage(preferences, RUNTIME_PREFERENCES, "stats"), TypeError);
  });
});

describe("followPeoplePreferences", () => {
  test("applies the stored choice, then each change until stopped", () => {
    const preferences = new Preferences({
      overrides: [["people", { shown: "members" }]]
    });
    const people = new PeopleFilter();
    const stop = followPeoplePreferences(preferences, people);
    assert.equal(people.shown, "members");

    preferences.assign(PEOPLE_PREFERENCES, "shown", "nobody");
    assert.equal(people.shown, "nobody");

    stop();
    preferences.assign(PEOPLE_PREFERENCES, "shown", "everyone");
    assert.equal(people.shown, "nobody");
  });
});

describe("followColorPickerPreferences", () => {
  test("hands the pickers the stored values, reports their changes and saves theirs", () => {
    const preferences = new Preferences({
      overrides: [["color-picker", { space: "okhsv", selector: "wheel" }]]
    });
    const sources: ColorPickerPreferenceSource[] = [];
    followColorPickerPreferences({
      follow: (source) => {
        sources.push(source);

        return () => undefined;
      }
    }, preferences);
    const [source] = sources;
    let changes = 0;

    assert.deepEqual(source.values(), {
      space: "okhsv",
      selector: "wheel",
      channels: "hsl",
      harmony: "none",
      discrete: false
    });

    const unwatch = source.watch(() => changes++);
    preferences.assign(COLOR_PICKER_PREFERENCES, "harmony", "triadic");
    unwatch();
    source.update({
      harmony: "none",
      space: "okhsv",
      discrete: true
    });

    assert.equal(changes, 1);
    assert.deepEqual(preferences.overrides("color-picker"), {
      space: "okhsv",
      selector: "wheel",
      discrete: true
    });
  });
});

describe("followKeyBindings", () => {
  test("binds the stored chords or the defaults, and keeps rebound actions as overrides", () => {
    const preferences = new Preferences({
      overrides: [["keys", { rotate: ["e"] }]]
    });
    const settings = followKeyBindings(preferences, kKeys);
    assert.deepEqual(settings.chordsBoundTo("rotate"), ["e"]);
    assert.deepEqual(settings.chordsBoundTo("flip"), ["h"]);

    settings.assign("rotate", ["x"]);
    assert.deepEqual(preferences.overrides("keys"), { rotate: ["x"] });

    preferences.receive("keys", {
      rotate: ["h"],
      flip: ["r"]
    });
    assert.deepEqual(settings.chordsBoundTo("rotate"), ["h"]);
    assert.deepEqual(settings.chordsBoundTo("flip"), ["r"]);
  });

  test("reports and writes back a stored chord it cannot read", () => {
    const preferences = new Preferences({
      overrides: [["keys", { rotate: ["not a chord"] }]]
    });
    const dropped: string[] = [];
    const settings = followKeyBindings(preferences, kKeys, (message) => dropped.push(message));

    assert.equal(dropped.length, 1);
    assert.deepEqual(settings.chordsBoundTo("rotate"), ["r"]);
    assert.deepEqual(preferences.overrides("keys"), {});
  });
});
