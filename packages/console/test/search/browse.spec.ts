// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { browse } from "#src/search/browse.ts";
import {
  bindVariables,
  registerBroken
} from "../helpers/registry/stubs.ts";
import { withNested } from "../helpers/registry/withNested.ts";

function createConsole(): CommandConsole {
  const commands = new CommandConsole();
  bindVariables(commands.registerNamespace("brush"), { ghost: true, size: 1 });
  commands.registerNamespace("audio");
  bindVariables(commands, { theme: "dark", grid: false });
  registerBroken(commands, "broken");
  commands.registerCommand("say", {
    description: "",
    args: [{ name: "text", type: "string", required: true }],
    execute: () => undefined
  });

  return commands;
}

function sections(
  { scoped, history }: CommandConsole
) {
  return browse(scoped, history.entries).map(({ kind, items }) => [
    kind,
    items.map((item) => `${item.label} > ${item.text}${item.run ? "!" : ""}`)
  ]);
}

describe("browse", () => {
  test("lists every readable toggle, then the root entries by name with what picking inserts", () => {
    const commands = createConsole();

    assert.deepEqual(sections(commands), [
      ["toggles", ["brush.ghost > brush.ghost false!", "grid > grid true!"]],
      ["namespaces", ["audio > audio.", "brush > brush."]],
      ["commands", [
        "/cd > /cd!",
        "/clear > /clear!",
        "/help > /help!",
        "/revert > /revert!",
        "/say > /say ",
        "/script > /script!"
      ]],
      ["variables", ["theme > theme"]]
    ]);
    assert.deepEqual(browse(commands.registry, [])[0].items.map((item) => item.checked), [true, false]);
  });

  test("puts the last three distinct lines first, newest first, to run again", () => {
    const commands = createConsole();
    for (const line of ["/help", "brush.size 2", "grid true", "brush.size 2", "/clear"]) {
      commands.history.push(line);
    }

    assert.deepEqual(sections(commands)[0], [
      "recent",
      ["/clear > /clear!", "brush.size 2 > brush.size 2!", "grid true > grid true!"]
    ]);
  });

  test("in a scope, lists its namespaces, members and toggles relative to it", () => {
    const { commands } = withNested();
    commands.enter("pixelart");

    assert.deepEqual(sections(commands), [
      ["toggles", ["preview.rotate > preview.rotate true!"]],
      ["namespaces", ["keybinds > keybinds.", "preview > preview."]]
    ]);
  });
});
