// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  bindProperty,
  type VariableSetResult
} from "#src/index.ts";
import {
  run,
  transcript
} from "../helpers/execution/run.ts";
import { withClampedBrush } from "../helpers/execution/withClampedBrush.ts";

describe("variables", () => {
  test("a write prints the value read back after the setter", async() => {
    const { commands, brush } = withClampedBrush();

    await run(commands, "brush.size", "brush.size 999", "brush.size big", "brush.mode ROTATEY");

    assert.deepEqual({ ...brush }, { size: 16, mode: "rotateY" });
    assert.deepEqual(transcript(commands), [
      "echo: brush.size",
      "info: 1",
      "echo: brush.size 999",
      "info: 16",
      "echo: brush.size big",
      "error: Expected a number, got \"big\"",
      "echo: brush.mode ROTATEY",
      "info: rotateY"
    ]);
  });

  test("a setter returning false or throwing becomes an error entry", async() => {
    const commands = new CommandConsole();
    commands.registerVariable("name", {
      type: "string",
      description: "",
      get: () => "a",
      set: (value) => {
        if (value === "taken") {
          throw new Error("\"taken\" is already bound to undo");
        }

        return false;
      }
    });

    assert.deepEqual(await run(commands, "name other", "name taken"), [
      "error: name rejected \"other\"",
      "error: \"taken\" is already bound to undo"
    ]);
  });

  test("an async setter keeps the echo pending and reads back once it settles", async() => {
    let name = "a";
    const write = Promise.withResolvers<VariableSetResult>();
    const commands = new CommandConsole();
    commands.registerVariable("name", {
      type: "string",
      description: "",
      get: () => name,
      set: (value) => write.promise.then(() => {
        name = value;
      })
    });

    const submitted = run(commands, "name b");
    await Promise.resolve();
    assert.equal(commands.scrollback[0].pending, true);
    write.resolve();

    assert.deepEqual(await submitted, ["info: b"]);
    assert.equal(commands.scrollback[0].pending, false);
  });

  test("a value with spaces must be quoted, unless the variable is a list", async() => {
    const state = {
      redo: "mod+y",
      tags: ["a"]
    };
    const commands = new CommandConsole();
    commands.registerVariable("redo", {
      type: "string",
      description: "",
      ...bindProperty(state, "redo")
    });
    commands.registerVariable("tags", {
      type: "string[]",
      description: "",
      ...bindProperty(state, "tags")
    });

    assert.deepEqual(
      await run(
        commands,
        "redo mod+y, mod+z",
        "redo \"mod+y",
        "redo \"mod+y, mod+z\"",
        "tags \"two words\" b",
        "tags \"\""
      ),
      [
        "error: redo takes one value; quote a value containing spaces",
        "error: Unterminated quote",
        "info: mod+y, mod+z",
        "info: \"two words\" b",
        "info: \"\""
      ]
    );
    assert.deepEqual(state.tags, []);

    state.tags = ["", "a"];
    assert.deepEqual(await run(commands, "tags"), ["error: tags holds an empty item"]);
  });
});
