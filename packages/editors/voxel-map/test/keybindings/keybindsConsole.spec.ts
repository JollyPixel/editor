// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { keybindsConsole } from "../../src/keybindings/keybindsConsole.ts";
import { EditorState } from "../../src/state/EditorState.ts";

function boot(
  preferences = new Preferences()
) {
  const commands = new CommandConsole();
  const state = new EditorState({ preferences });
  const handle = keybindsConsole(commands, { state });

  async function run(
    line: string
  ): Promise<string> {
    const printed = await commands.submit(line);

    return printed.map((entry) => `${entry.kind}: ${entry.text}`).join("\n");
  }

  return {
    commands,
    state,
    handle,
    run
  };
}

describe("keybinds console", () => {
  test("groups each action under its feature", async() => {
    const { run } = boot();

    assert.equal(await run("keybinds.orient.rotateClockwise"), "info: KeyE");

    assert.equal(await run("keybinds.edit.redo"), "info: Mod+y Mod+Shift+z");
  });

  test("a write rebinds the action and survives a reboot", async() => {
    const preferences = new Preferences();
    const first = boot(preferences);

    await first.commands.submit("keybinds.view.grid Digit1");
    assert.deepEqual(first.state.mapKeyBindings.chordsBoundTo("view.grid"), [
      "Digit1"
    ]);

    const second = boot(preferences);
    assert.deepEqual(second.state.mapKeyBindings.chordsBoundTo("view.grid"), [
      "Digit1"
    ]);
  });

  test("a conflicting write prints an error and keeps the bindings", async() => {
    const { state, run } = boot();

    assert.match(
      await run("keybinds.brush.mode g"),
      /^error: .*bound to both "brush\.mode" and "brush\.ghost"/
    );
    assert.deepEqual(state.mapKeyBindings.chordsBoundTo("brush.mode"), ["r"]);
  });

  test("reset restores one action, or every action", async() => {
    const preferences = new Preferences();
    const { commands, state, run } = boot(preferences);
    await commands.submit("keybinds.tool.brush p");
    await commands.submit("keybinds.tool.select n");

    assert.equal(await run("/keybinds.reset tool.brush"), "info: tool.brush restored to b");
    assert.deepEqual(state.mapKeyBindings.chordsBoundTo("tool.select"), ["n"]);

    await commands.submit("/keybinds.reset");
    assert.deepEqual(preferences.overrides("voxel-map-keybindings"), {});
  });

  test("unregister removes every keybinds namespace", () => {
    const { commands, handle } = boot();

    handle.unregister();

    assert.equal(commands.registry.namespace("keybinds"), undefined);
    assert.equal(commands.registry.namespace("keybinds.brush"), undefined);
  });
});
