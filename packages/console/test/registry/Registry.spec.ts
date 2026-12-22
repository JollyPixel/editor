// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  type RegisteredEntry
} from "#src/index.ts";
import {
  bindVariables,
  stubCommands
} from "../helpers/registry/stubs.ts";
import { withNested } from "../helpers/registry/withNested.ts";

function addresses(
  entries: Iterable<RegisteredEntry> = []
): string[] {
  return Array.from(entries, (entry) => entry.address);
}

describe("Registry", () => {
  test("iterates the root scope first, then namespaces, each with commands before variables", () => {
    const commands = new CommandConsole();
    const { registry } = commands;
    const brush = commands.registerNamespace("brush", { description: "Voxel brush" });
    commands.registerNamespace("audio");
    bindVariables(brush, { size: 1 }, { size: "Brush size" });
    stubCommands(brush, { grow: "Grow the brush" });

    assert.deepEqual(addresses(registry), ["", "brush", "audio"]);
    assert.equal([...registry][0], registry.root);
    assert.deepEqual(
      Array.from(
        registry.namespace("brush") ?? [],
        ({ kind, address, description }) => [kind, address, description]
      ),
      [
        ["command", "brush.grow", "Grow the brush"],
        ["variable", "brush.size", "Brush size"]
      ]
    );
  });

  test("iteration follows registrations made after an earlier pass", () => {
    const commands = new CommandConsole();
    const { root } = commands.registry;
    commands.unregister();
    assert.deepEqual(addresses(root), []);

    const grow = commands.registerCommand("grow", {
      description: "",
      execute: () => undefined
    });
    assert.deepEqual(addresses(root), ["grow"]);
    const size = commands.registerVariable("size", {
      type: "number",
      description: "",
      get: () => 1,
      set: () => undefined
    });
    assert.deepEqual(addresses(root), ["grow", "size"]);
    assert.deepEqual(addresses(root.commands()), ["grow"]);

    grow.unregister();
    assert.deepEqual(addresses(root), ["size"]);
    assert.deepEqual(addresses(root.commands()), []);

    size.unregister();
    assert.deepEqual(addresses(root), []);
  });
});

describe("nested namespaces", () => {
  test("a nested namespace makes its parent exist and resolves addresses at the last dot", () => {
    const { registry } = withNested().commands;
    const pixelart = registry.namespace("pixelart");
    assert.ok(pixelart);

    assert.deepEqual([pixelart.name, pixelart.description, pixelart.implicit], ["pixelart", "", true]);
    assert.deepEqual(addresses(registry.children(registry.root)), ["pixelart", "brush"]);
    assert.deepEqual(addresses(registry.children(pixelart)), ["pixelart.keybinds", "pixelart.preview"]);
    assert.equal(registry.namespace("pixelart.keybinds")?.name, "keybinds");
    assert.equal(registry.resolveVariable("pixelart.keybinds.undo")?.name, "undo");
    assert.equal(registry.resolveCommand("pixelart.keybinds.reset")?.namespace.address, "pixelart.keybinds");
    assert.equal(registry.resolveVariable("pixelart.undo"), undefined);
  });

  test("a parent registered on its own keeps its children, and leaves with the last of them", () => {
    const commands = new CommandConsole();
    const { registry } = commands;
    const child = commands.registerNamespace("a.b");
    const parent = commands.registerNamespace("a", { description: "Parent" });
    assert.equal(registry.namespace("a")?.description, "Parent");
    assert.equal(registry.namespace("a")?.implicit, false);

    parent.unregister();
    assert.equal(registry.namespace("a")?.implicit, true);
    assert.ok(registry.namespace("a.b"));

    child.unregister();
    assert.equal(registry.namespace("a"), undefined);
  });
});
