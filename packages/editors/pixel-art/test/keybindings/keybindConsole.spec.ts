// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import { followKeyBindings } from "@jolly-pixel/editor.host";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { PIXEL_ART_KEYBINDINGS } from "../../src/preferences.ts";
import { pixelArtConsole } from "../../src/console/pixelArtConsole.ts";
import { UvNetLibrary } from "../../src/uv/nets/UvNetLibrary.ts";

function boot(
  preferences = new Preferences()
) {
  const commands = new CommandConsole();
  const settings = followKeyBindings(
    preferences,
    PIXEL_ART_KEYBINDINGS
  );
  pixelArtConsole(commands, {
    keyBindingSettings: settings,
    uvNets: new UvNetLibrary()
  });

  return {
    settings,
    stored: () => preferences.overrides("pixel-art-keybindings"),
    async run(line: string): Promise<string> {
      const printed = await commands.submit(line);

      return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
    }
  };
}

describe("keybind console", () => {
  test("prints every binding of an action, and refuses a conflict or a malformed chord", async() => {
    const { run, settings, stored } = boot();

    for (const [line, printed] of [
      ["pixelart.keybinds.selectAll", "info: Mod+a"],
      ["pixelart.keybinds.redo", "info: Mod+y Mod+Shift+z"],
      [
        "pixelart.keybinds.copy \"Mod+z\"",
        "error: Key chord \"Mod+z\" is bound to both \"copy\" and \"undo\""
      ],
      ["pixelart.keybinds.undo \"mod+z\"", "error: Invalid key chord: \"mod+z\""]
    ]) {
      assert.equal(await run(line), printed, line);
    }
    assert.deepEqual(settings.chordsBoundTo("copy"), ["Mod+c"]);
    assert.deepEqual(stored(), {});
  });

  test("a write survives a reboot on the same preferences, and an empty one unbinds", async() => {
    const preferences = new Preferences();
    const { run } = boot(preferences);

    await run("pixelart.keybinds.undo \"Mod+u\"");
    assert.equal(
      await run("pixelart.keybinds.redo Mod+y Mod+Shift+u"),
      "info: Mod+y Mod+Shift+u"
    );
    await run("pixelart.keybinds.delete \"\"");

    const { settings } = boot(preferences);
    assert.deepEqual(settings.keyBindings.overrides, {
      undo: ["Mod+u"],
      redo: ["Mod+y", "Mod+Shift+u"],
      delete: []
    });
    assert.deepEqual(settings.chordsBoundTo("undo"), ["Mod+u"]);
    assert.deepEqual(settings.chordsBoundTo("delete"), []);
  });

  test("reset restores one action, or every shortcut", async() => {
    const { run, settings, stored } = boot();
    await run("pixelart.keybinds.undo \"Mod+u\"");
    await run("pixelart.keybinds.delete \"Backspace\"");

    assert.equal(await run("/pixelart.keybinds.reset undo"), "info: undo restored to Mod+z");
    assert.deepEqual(settings.keyBindings.overrides, { delete: ["Backspace"] });
    assert.deepEqual(stored(), { delete: ["Backspace"] });

    assert.equal(await run("/pixelart.keybinds.reset"), "info: Every shortcut restored");
    assert.deepEqual(settings.keyBindings.overrides, {});
    assert.deepEqual(stored(), {});
  });
});
