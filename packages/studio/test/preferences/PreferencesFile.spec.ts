// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ChordConflictError,
  defineKeyBindings,
  Preferences,
  type PreferenceChange
} from "@jolly-pixel/preferences";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { STUDIO_PREFERENCES } from "../../shared/preferences.ts";
import { PreferencesFile } from "../../src/preferences/PreferencesFile.ts";
import { restoreMirrored } from "../../src/preferences/PreferencesMirror.ts";
import { InvalidPreferencesFileError } from "../../src/preferences/errors/InvalidPreferencesFileError.ts";

// CONSTANTS
const kKeys = defineKeyBindings({
  name: "map-keys",
  label: "Voxel map",
  defaults: {
    "tool.brush": "b",
    "tool.select": "m"
  },
  actions: {
    "tool.brush": {
      label: "Brush tool",
      group: "Tools"
    },
    "tool.select": {
      label: "Select tool",
      group: "Tools"
    }
  }
});
const kScopes = new PreferenceScopes({
  scopes: [STUDIO_PREFERENCES, kKeys],
  common: []
}, []);

function readFile(
  value: unknown
): Promise<PreferencesFile> {
  return PreferencesFile.read(new Blob([JSON.stringify(value)]), kScopes);
}

describe("PreferencesFile", () => {
  test("replaces each scope it carries, defaults included", async() => {
    const source = new Preferences({
      overrides: [["studio", { theme: "dark" }], ["map-keys", { "tool.brush": ["n"] }]]
    });
    const target = new Preferences({
      overrides: [["studio", { density: "compact" }]]
    });

    const { blob } = PreferencesFile.export(source, kScopes).toDownload();
    (await PreferencesFile.read(blob, kScopes)).applyTo(target);

    assert.deepEqual(target.overrides("studio"), { theme: "dark" });
    assert.deepEqual(target.overrides("map-keys"), { "tool.brush": ["n"] });
  });

  test("drops unknown scopes and fields and leaves scopes it does not carry", async() => {
    const target = new Preferences({
      overrides: [["map-keys", { "tool.select": ["s"] }]]
    });

    const file = await readFile({
      preferences: {
        "other-editor": { grid: false },
        studio: {
          theme: "light",
          zoom: 2,
          density: "huge"
        }
      }
    });
    file.applyTo(target);

    assert.equal(file.size, 1);
    assert.deepEqual(target.overrides("studio"), { theme: "light" });
    assert.deepEqual(target.overrides("map-keys"), { "tool.select": ["s"] });
  });

  test("refuses a file that is not JSON or carries conflicting shortcuts", async() => {
    await assert.rejects(
      PreferencesFile.read(new Blob(["theme=dark"]), kScopes),
      InvalidPreferencesFileError
    );
    await assert.rejects(readFile({ theme: "dark" }), InvalidPreferencesFileError);
    await assert.rejects(readFile({
      preferences: {
        "map-keys": { "tool.brush": ["m"] }
      }
    }), ChordConflictError);
  });
});

describe("restoreMirrored", () => {
  test("replaces each declared scope with its mirrored fields the scope accepts", () => {
    const changes: PreferenceChange[] = [];
    const preferences = new Preferences({
      overrides: [["studio", { theme: "light", density: "compact" }]],
      write: (change) => changes.push(change)
    });

    restoreMirrored(preferences, kScopes, {
      studio: { theme: "dark", density: "huge", removed: true },
      terrain: { brush: 4 }
    });

    assert.deepEqual(preferences.overrides("studio"), { theme: "dark" });
    assert.deepEqual(preferences.overrides("terrain"), {});
    assert.deepEqual(
      changes.map((change) => [change.scope, change.overrides]),
      [["studio", { theme: "dark" }]]
    );
  });
});
