// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { run } from "../helpers/execution/run.ts";
import { withNested } from "../helpers/registry/withNested.ts";

describe("/cd", () => {
  test("names inside the scope win over the root, full addresses still resolve", async() => {
    const { commands, bindings, resets } = withNested();

    await run(commands, "/cd pixelart.keybinds", "undo mod+u", "/reset", "/brush.reset");

    assert.equal(commands.scope.address, "pixelart.keybinds");
    assert.equal(bindings.undo, "mod+u");
    assert.deepEqual(resets, ["pixelart.keybinds", "brush"]);
  });

  test("enters relative to the scope, goes up with .., and back to the root with no name", async() => {
    const { commands } = withNested();
    const changes: string[] = [];
    commands.on("scope-changed", () => changes.push(commands.scope.address));

    const printed = await run(
      commands,
      "/cd pixelart",
      "/cd keybinds",
      "/cd keybinds",
      "/cd pixelart.keybind",
      "/cd ..",
      "/cd",
      "/cd .."
    );

    assert.deepEqual(changes, ["pixelart", "pixelart.keybinds", "pixelart", ""]);
    assert.deepEqual(printed, [
      "error: Unknown namespace \"keybinds\"",
      "error: Unknown namespace \"pixelart.keybind\". Did you mean pixelart.keybinds?"
    ]);
  });

  test("falls back to the nearest namespace still registered, and returns with it", () => {
    const { commands } = withNested();
    const layers = commands.registerNamespace("pixelart.layers");

    commands.enter("pixelart.layers");
    layers.unregister();
    assert.equal(commands.scope.address, "pixelart");

    commands.registerNamespace("pixelart.layers");
    assert.equal(commands.scope.address, "pixelart.layers");
  });

  test("/help with no name describes the scope and its nested namespaces", async() => {
    const { commands } = withNested();

    assert.deepEqual(await run(commands, "/cd pixelart", "/help"), [
      [
        "info: pixelart",
        "Namespaces",
        "  pixelart.keybinds  Pixel-art keyboard shortcuts",
        "  pixelart.preview"
      ].join("\n")
    ]);
  });
});
