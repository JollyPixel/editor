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
import { KeybindingSettings } from "../../../src/shell/settings/KeybindingSettings.ts";
import {
  mount,
  readText,
  settle
} from "../../helpers/elements.ts";

// CONSTANTS
const kCamera = definePreferences({
  name: "camera",
  label: "Camera",
  fields: {
    forward: {
      type: "key",
      label: "Move forward",
      default: ["KeyW"]
    }
  }
});
const kPixelArt = definePreferences({
  name: "pixel-art",
  label: "Pixel art",
  fields: {
    rotate: {
      type: "chord",
      label: "Rotate clockwise",
      default: ["r"]
    },
    flip: {
      type: "chord",
      label: "Flip vertically",
      default: ["v"]
    }
  }
});

async function keybindings() {
  const preferences = new Preferences();
  const mounted = await mount(Object.assign(new KeybindingSettings(), {
    scopes: [kCamera, kPixelArt],
    shortcutScopes: [kPixelArt],
    preferences
  }));

  return {
    ...mounted,
    preferences,
    keys: (action: string) => mounted.all(`[data-action="${action}"] kbd`).map(readText),
    async record(
      action: string,
      key: string
    ): Promise<void> {
      await mounted.click(`[data-action="${action}"] jolly-button`);
      window.dispatchEvent(new KeyboardEvent("keydown", {
        key,
        code: `Key${key.toUpperCase()}`,
        cancelable: true
      }));
      await settle(mounted.element);
    }
  };
}

describe("KeybindingSettings", () => {
  test("rebinds a shortcut, refuses a chord another action holds, then resets it", async() => {
    using settings = await keybindings();

    await settings.record("rotate", "e");
    assert.deepEqual(settings.keys("rotate"), ["E"]);
    await settings.record("rotate", "v");
    assert.equal(settings.text("[role=alert]"), "V is already bound to \"Flip vertically\".");
    assert.deepEqual(settings.keys("rotate"), ["E"]);
    assert.deepEqual(settings.preferences.overrides("pixel-art"), { rotate: ["e"] });

    await settings.click("[data-action=rotate] [label=Reset]");
    assert.deepEqual(settings.keys("rotate"), ["R"]);
    assert.equal(settings.all("[role=alert]").length, 0);
    await settings.click("[data-action=rotate] [label=Unbind]");
    assert.equal(settings.text("[data-action=rotate] .unbound"), "Unbound");
    await settings.click("[data-scope=pixel-art] [slot=actions]");
    assert.deepEqual(settings.keys("rotate"), ["R"]);
  });

  test("warns when a camera key also triggers an editor shortcut", async() => {
    using settings = await keybindings();

    await settings.record("forward", "r");

    assert.equal(
      settings.text("[data-clash=forward]"),
      "Also triggers \"Rotate clockwise\" (Pixel art)."
    );
  });

  test("lists only the shortcuts searched for", async() => {
    using settings = await keybindings();

    settings.find("jolly-search").dispatchEvent(new CustomEvent("jolly-input", {
      detail: { value: "flip" }
    }));
    await settle(settings.element);

    assert.deepEqual(settings.all(".label").map(readText), ["Flip vertically"]);
  });
});
