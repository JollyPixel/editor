// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { PagePreferences } from "../../../src/shell/settings/PagePreferences.ts";
import {
  chordScope,
  toggleScope
} from "../../helpers/preferenceScopes.ts";

describe("PagePreferences", () => {
  test("resets every scope of the page, shortcuts included, and leaves the others", () => {
    const preferences = new Preferences({
      overrides: [
        ["grid", { enabled: true }],
        ["grid-keybindings", { toggle: ["h"] }],
        ["theme", { dark: true }]
      ]
    });
    const page = new PagePreferences(
      preferences,
      [toggleScope("grid", "Grid"), chordScope("grid-keybindings", "Grid")]
    );

    assert.equal(page.customized, true);
    page.reset();

    assert.equal(page.customized, false);
    assert.deepEqual(preferences.overrides("grid"), {});
    assert.deepEqual(preferences.overrides("grid-keybindings"), {});
    assert.deepEqual(preferences.overrides("theme"), { dark: true });
  });
});
