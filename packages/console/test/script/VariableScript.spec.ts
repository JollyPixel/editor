// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  type ScriptDraft
} from "#src/index.ts";
import { withBrush } from "../helpers/script/withBrush.ts";

function changes(
  draft: ScriptDraft
): string[] {
  return draft.changes.map(
    (change) => `${change.line}: ${change.address} = ${JSON.stringify(change.value)}`
  );
}

function diagnostics(
  draft: ScriptDraft
): string[] {
  return draft.diagnostics.map(
    (diagnostic) => `${diagnostic.line}:${diagnostic.start}-${diagnostic.end} ${diagnostic.message}`
  );
}

describe("VariableScript", () => {
  test("writes root variables, then each namespace with variables, with descriptions and types", () => {
    const { commands } = withBrush();
    const brush = [
      "; Voxel brush",
      "[brush]",
      "; Brush size in voxels <number>",
      "size = 1",
      "; <build|replace>",
      "mode = build",
      "; Preview the block under the cursor <boolean>",
      "ghost = true",
      "; Name shown in the toolbar <string>",
      "label = main brush"
    ];

    const script = commands.editScript();
    const draft = script.parse(script.text);

    assert.deepEqual(script.text.split("\n"), ["; Ambient theme <dark|light>", "theme = dark", "", ...brush]);
    assert.equal(draft.ok, true);
    assert.deepEqual(changes(draft), []);
    assert.deepEqual([1, 2, 7].map((line) => draft.valueType(line)), [undefined, "enum", "number"]);

    const scoped = commands.editScript("BRUSH");
    assert.equal(scoped.scope, "brush");
    assert.deepEqual(scoped.text.split("\n"), brush);
  });

  test("quotes a value only when it would not read back as written", () => {
    const { commands, brush } = withBrush();

    for (const [label, written] of [
      ["", "\"\""],
      [" padded", "\" padded\""],
      ["\"quoted\" \\ name", "\"\\\"quoted\\\" \\\\ name\""],
      ["a = b ; c", "a = b ; c"]
    ]) {
      brush.label = label;
      const script = commands.editScript("brush");

      assert.ok(script.text.endsWith(`label = ${written}`), label);
      assert.deepEqual(changes(script.parse(script.text)), [], label);
    }
  });

  test("lists edited keys only, with coerced values, matching keys and sections in any case", () => {
    const { commands } = withBrush();

    const draft = commands.editScript().parse([
      "THEME = Light",
      "[Brush]",
      "size = 4",
      "Mode = build",
      "ghost = off",
      "label = \"  spaced \""
    ].join("\n"));

    assert.deepEqual(diagnostics(draft), []);
    assert.deepEqual(changes(draft), [
      "1: theme = \"light\"",
      "3: brush.size = 4",
      "5: brush.ghost = false",
      "6: brush.label = \"  spaced \""
    ]);
  });

  test("compares with the script as written, or the live value of a key it did not write", () => {
    const { commands, brush } = withBrush();
    const script = commands.editScript("brush");
    brush.size = 9;

    const edited = script.parse(script.text.replace("mode = build", "mode = replace"));

    assert.deepEqual(changes(edited), ["6: brush.mode = \"replace\""]);
    assert.deepEqual(changes(script.parse("theme = dark\nbrush.size = 3")), ["2: brush.size = 3"]);
  });

  test("reports each malformed line with its range and keeps no change for it", () => {
    const { commands } = withBrush();

    const draft = commands.editScript().parse([
      "[brsh]",
      "size = 2",
      "[brush",
      "size = big",
      "sise = 2",
      "size = 3",
      "mode = \"build",
      "mode = \"build\" x",
      "just words",
      " = 4",
      "ghost =",
      "[]",
      "[brush]",
      "label = \"a\" x"
    ].join("\n"));

    assert.equal(draft.ok, false);
    assert.deepEqual(changes(draft), []);
    assert.deepEqual(diagnostics(draft), [
      "1:1-5 Unknown namespace \"brsh\". Did you mean brush?",
      "3:1-6 Expected \"]\" at the end of the section",
      "4:7-10 Expected a number, got \"big\"",
      "5:0-4 Unknown variable \"brush.sise\". Did you mean brush.size?",
      "6:0-4 brush.size is already set on line 4",
      "7:7-13 Unterminated quote",
      "8:0-4 brush.mode is already set on line 7",
      "9:0-10 Expected name = value",
      "10:1-2 Expected a name before =",
      "11:6-7 Expected a boolean (true, false, yes, no, on, off, 1, 0), got \"\"",
      "12:1-1 Expected a namespace name",
      "14:8-13 Unexpected text after the closing quote"
    ]);
  });

  test("a list key reads and writes its items like the prompt", () => {
    const commands = new CommandConsole();
    commands.registerVariable("tags", {
      type: "string[]",
      description: "Labels",
      get: () => ["two words", "b"],
      set: () => undefined
    });
    const script = commands.editScript();

    assert.equal(script.text, "; Labels <string[]>\ntags = \"two words\" b");
    assert.deepEqual(changes(script.parse(script.text)), []);
    assert.equal(script.parse(script.text).valueType(2), "string");
    assert.deepEqual(changes(script.parse("tags = b \"two words\"")), ["1: tags = [\"b\",\"two words\"]"]);
    assert.deepEqual(changes(script.parse("tags =")), ["1: tags = []"]);
    assert.deepEqual(diagnostics(script.parse("tags = a \"b")), [
      "1:7-11 Expected a closing quote, got \"a \"b\""
    ]);
  });
});
