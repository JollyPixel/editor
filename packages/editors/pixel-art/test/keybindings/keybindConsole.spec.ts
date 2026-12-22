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

// CONSTANTS
const kScope = "pixel-art-keybindings";

function boot(
  preferences = new Preferences()
) {
  const commands = new CommandConsole();
  const keyBindingSettings = followKeyBindings(
    preferences,
    PIXEL_ART_KEYBINDINGS
  );
  pixelArtConsole(commands, {
    keyBindingSettings,
    uvNets: new UvNetLibrary()
  });

  return {
    commands,
    keyBindingSettings
  };
}

async function run(
  commands: CommandConsole,
  line: string
): Promise<string> {
  const printed = await commands.submit(line);

  return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
}

describe("keybind console", () => {
  test("exposes the Select All binding and a reset command", async() => {
    const { commands } = boot();
    assert.equal(await run(commands, "pixelart.keybinds.selectAll"), "info: Mod+a");
    assert.notEqual(commands.registry.resolveCommand("pixelart.keybinds.reset"), undefined);
  });

  test("a read prints every binding of the action", async() => {
    const { commands } = boot();

    assert.equal(await run(commands, "pixelart.keybinds.redo"), "info: Mod+y Mod+Shift+z");
  });

  test("a write survives a reboot on the same preferences", async() => {
    const preferences = new Preferences();
    const first = boot(preferences);

    await first.commands.submit("pixelart.keybinds.undo \"Mod+u\"");
    assert.equal(
      await run(first.commands, "pixelart.keybinds.redo Mod+y Mod+Shift+u"),
      "info: Mod+y Mod+Shift+u"
    );

    const second = boot(preferences);
    assert.deepEqual(second.keyBindingSettings.keyBindings.overrides, {
      undo: ["Mod+u"],
      redo: ["Mod+y", "Mod+Shift+u"]
    });
    assert.deepEqual(second.keyBindingSettings.chordsBoundTo("undo"), ["Mod+u"]);
  });

  test("a conflict prints the KeyChordConflictError message and stores nothing", async() => {
    const preferences = new Preferences();
    const { commands, keyBindingSettings } = boot(preferences);

    assert.equal(
      await run(commands, "pixelart.keybinds.copy \"Mod+z\""),
      "error: Key chord \"Mod+z\" is bound to both \"copy\" and \"undo\""
    );
    assert.deepEqual(keyBindingSettings.chordsBoundTo("copy"), ["Mod+c"]);
    assert.deepEqual(preferences.overrides(kScope), {});
  });

  test("an empty value unbinds the action", async() => {
    const { commands, keyBindingSettings } = boot();

    await commands.submit("pixelart.keybinds.delete \"\"");

    assert.deepEqual(keyBindingSettings.chordsBoundTo("delete"), []);
    assert.deepEqual(keyBindingSettings.keyBindings.overrides, { delete: [] });
  });

  test("a malformed binding prints the InvalidKeyChordError message", async() => {
    const { commands } = boot();

    assert.equal(
      await run(commands, "pixelart.keybinds.undo \"mod+z\""),
      "error: Invalid key chord: \"mod+z\""
    );
  });

  test("/pixelart.keybinds.reset restores one action and clears its stored entry", async() => {
    const preferences = new Preferences();
    const { commands, keyBindingSettings } = boot(preferences);
    await commands.submit("pixelart.keybinds.undo \"Mod+u\"");
    await commands.submit("pixelart.keybinds.delete \"Backspace\"");

    assert.equal(await run(commands, "/pixelart.keybinds.reset undo"), "info: undo restored to Mod+z");
    assert.deepEqual(keyBindingSettings.keyBindings.overrides, { delete: ["Backspace"] });
    assert.deepEqual(preferences.overrides(kScope), { delete: ["Backspace"] });
  });

  test("/pixelart.keybinds.reset without an action restores every shortcut", async() => {
    const preferences = new Preferences();
    const { commands, keyBindingSettings } = boot(preferences);
    await commands.submit("pixelart.keybinds.undo \"Mod+u\"");
    await commands.submit("pixelart.keybinds.delete \"Backspace\"");

    assert.equal(await run(commands, "/pixelart.keybinds.reset"), "info: Every shortcut restored");
    assert.deepEqual(keyBindingSettings.keyBindings.overrides, {});
    assert.deepEqual(preferences.overrides(kScope), {});
  });
});
