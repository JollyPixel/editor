// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  definePreferences,
  Preferences
} from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { PreferenceForm } from "../../../src/shell/settings/PreferenceForm.ts";
import {
  mount,
  settle
} from "../../helpers/elements.ts";

// CONSTANTS
const kScope = definePreferences({
  name: "viewport",
  label: "Viewport",
  fields: {
    grid: {
      type: "boolean",
      label: "Grid",
      default: true
    },
    accent: {
      type: "color",
      label: "Accent",
      default: null
    }
  }
});

describe("PreferenceForm", () => {
  test("writes each field to its preference and follows the changes made elsewhere", async() => {
    const preferences = new Preferences();
    using form = await mount(Object.assign(new PreferenceForm(), {
      scope: kScope,
      preferences
    }));

    await form.change("[data-preference=grid]", false);
    await form.change("[data-preference=accent]", "#ff0000");
    assert.deepEqual(preferences.overrides("viewport"), { grid: false, accent: "#ff0000" });
    await form.change("[data-preference=accent]", "");
    assert.equal(preferences.values(kScope).accent, null);

    preferences.assign(kScope, "accent", "#00ff00");
    await settle(form.element);
    assert.equal(Reflect.get(form.find("[data-preference=accent]"), "value"), "#00ff00");
  });
});
