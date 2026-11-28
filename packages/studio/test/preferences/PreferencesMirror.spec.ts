// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Preferences,
  type PreferenceChange
} from "@jolly-pixel/preferences";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { SHELL_PREFERENCES } from "../../shared/preferences.ts";
import { restoreMirrored } from "../../src/preferences/PreferencesMirror.ts";

describe("restoreMirrored", () => {
  test("replaces each declared scope with its mirrored fields the scope accepts", () => {
    const changes: PreferenceChange[] = [];
    const preferences = new Preferences({
      overrides: [["studio", { theme: "light", density: "compact" }]],
      write: (change) => changes.push(change)
    });

    restoreMirrored(preferences, new PreferenceScopes(SHELL_PREFERENCES, []), {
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
