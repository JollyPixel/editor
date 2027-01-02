// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { CodeAppearance } from "#src/appearance/CodeAppearance.ts";
import { followCodePreferences } from "#src/appearance/followCodePreferences.ts";
import { CODE_PREFERENCES } from "#src/preferences.ts";

describe("CodeAppearance", () => {
  test("rows are whole pixels, 20 px tall at the default size", () => {
    const { defaults } = CODE_PREFERENCES;
    const cases = [
      [{}, 20],
      [{ lineHeight: "compact" }, 18],
      [{ fontSize: 20, lineHeight: "relaxed" }, 36]
    ] as const;
    for (const [changed, height] of cases) {
      assert.equal(new CodeAppearance({ ...defaults, ...changed }).lineHeight, height);
    }
  });

  test("the page and the code follow the preferences until released", () => {
    const preferences = new Preferences();
    const page = document.createElement("div");
    const code = { preferences: CODE_PREFERENCES.defaults };
    const release = followCodePreferences({ preferences, page, code });

    assert.equal(page.style.getPropertyValue("--code-theme-keyword"), "");

    preferences.update(CODE_PREFERENCES, {
      theme: "one",
      font: "fira-code",
      fontSize: 16
    });
    assert.equal(page.style.getPropertyValue("--code-theme-keyword"), "light-dark(#a626a4, #c678dd)");
    assert.equal(page.style.getPropertyValue("--code-theme-font-size"), "16px");
    assert.match(page.style.getPropertyValue("--code-theme-font-family"), /^"Fira Code", ui-monospace/);
    assert.equal(code.preferences.fontSize, 16);

    preferences.assign(CODE_PREFERENCES, "theme", "default");
    assert.equal(page.style.getPropertyValue("--code-theme-keyword"), "");

    release();
    preferences.assign(CODE_PREFERENCES, "fontSize", 20);
    assert.equal(code.preferences.fontSize, 16);
  });
});
