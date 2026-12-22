// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CommandConsole } from "#src/index.ts";
import { classify } from "#src/input/classify.ts";
import {
  bindVariables,
  stubCommands
} from "../helpers/registry/stubs.ts";

test("classify resolves a command after /, an exact variable name, or a search", () => {
  const commands = new CommandConsole();
  const brush = commands.registerNamespace("brush");
  bindVariables(commands, { fps: 60 });
  bindVariables(brush, { size: 1 });
  stubCommands(brush, { grow: "" });

  const cases = {
    "": "search ",
    "/": "command undefined",
    "/Brush.Grow 2": "command brush.grow",
    "/unknown": "command undefined",
    "  /clear": "command clear",
    "brush.size": "variable brush.size",
    "BRUSH.SIZE 3": "variable brush.size",
    "brush.size ": "variable brush.size",
    fps: "variable fps",
    "brush.si": "search brush.si",
    brush: "search brush",
    "brush.grow": "search brush.grow",
    " ?fps ": "search fps",
    "\"fps\"": "search \"fps\"",
    size: "search size"
  };
  for (const [line, expected] of Object.entries(cases)) {
    const input = classify(line, commands.registry);
    const found = {
      search: () => input.mode === "search" && input.query,
      command: () => input.mode === "command" && input.command?.address,
      variable: () => input.mode === "variable" && input.variable.address
    };

    assert.equal(`${input.mode} ${found[input.mode]()}`, expected, line);
  }
});
