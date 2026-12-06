// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  definePreferences,
  type PreferenceScope
} from "@jolly-pixel/preferences";
import { ProjectRights } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  SHELL_PREFERENCES,
  STUDIO_PREFERENCES
} from "../../../shared/preferences.ts";
import { SettingsSections } from "../../../src/shell/settings/SettingsSections.ts";

// CONSTANTS
const kTours = definePreferences({
  name: "tours",
  label: "Tours",
  fields: {
    seen: {
      type: "boolean",
      label: "Seen",
      default: false
    }
  }
});

function sections(
  shellScopes: Iterable<PreferenceScope>
): SettingsSections {
  return new SettingsSections({
    user: {
      online: false,
      rights: ProjectRights.NONE
    },
    shellScopes
  });
}

describe("SettingsSections shell scopes", () => {
  test("gathers the shell scopes into Appearance, Studio, Viewport and Color picker", () => {
    const settings = sections([...SHELL_PREFERENCES.scopes, ...SHELL_PREFERENCES.common]);
    const forms = Object.fromEntries(
      ["appearance", "studio", "viewport", "color-picker"].map((id) => {
        const section = settings.find(id);
        assert.ok(section?.kind === "preferences");

        return [id, section.forms.map((scope) => scope.name)];
      })
    );

    assert.deepEqual(forms, {
      appearance: ["studio"],
      studio: ["studio-general", "lantern"],
      viewport: ["runtime", "camera"],
      "color-picker": ["color-picker"]
    });
    const viewport = settings.find("viewport");
    assert.ok(viewport?.kind === "preferences");
    assert.deepEqual(viewport.keyBindings.map((scope) => scope.name), ["camera"]);
  });

  test("leaves out a page none of whose scopes is given", () => {
    const settings = sections([STUDIO_PREFERENCES]);

    assert.deepEqual(
      settings.tabs[0].groups.map((group) => group.sections.map((section) => section.id)),
      [["account", "appearance"]]
    );
  });

  test("gives a shell scope no page lists a page of its own under You", () => {
    const settings = sections([STUDIO_PREFERENCES, kTours]);

    assert.deepEqual(
      settings.tabs[0].groups[0].sections.map((section) => section.id),
      ["account", "appearance", "tours"]
    );
  });
});
