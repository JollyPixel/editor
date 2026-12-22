// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  type ScriptResult,
  type VariableScript
} from "#src/index.ts";
import {
  run,
  transcript
} from "../helpers/execution/run.ts";
import { bindVariables } from "../helpers/registry/stubs.ts";
import { withNested } from "../helpers/registry/withNested.ts";
import { withBrush } from "../helpers/script/withBrush.ts";

function save(
  commands: CommandConsole,
  text: string,
  scope?: string
): Promise<ScriptResult> {
  return commands.applyScript(commands.editScript(scope).parse(text));
}

function recordRequests(
  commands: CommandConsole
): VariableScript[] {
  const requested: VariableScript[] = [];
  commands.on("script-requested", (script) => requested.push(script));

  return requested;
}

describe("/script", () => {
  test("requests a script over every variable, or one namespace's", async() => {
    const { commands } = withBrush();
    const requested = recordRequests(commands);

    const printed = await run(commands, "/script", "/script Brush", "/script nope", "/script audio");

    assert.deepEqual(requested.map((script) => script.scope), [null, "brush"]);
    assert.deepEqual(printed, [
      "error: Unknown namespace \"nope\"",
      "error: audio has no variables"
    ]);
  });

  test("in a scope, edits that namespace and the nested ones as full-address sections", async() => {
    const { commands, bindings } = withNested();
    const requested = recordRequests(commands);

    await run(commands, "/cd pixelart", "/script");
    const [script] = requested;
    await commands.applyScript(script.parse(script.text.replace("undo = mod+z", "undo = mod+u")));

    assert.equal(script.scope, "pixelart");
    assert.deepEqual(script.text.match(/^\[.*/gm), ["[pixelart.keybinds]", "[pixelart.preview]"]);
    assert.equal(bindings.undo, "mod+u");
  });

  test("completes the namespaces that hold variables", async() => {
    const { commands } = withBrush();
    const [arg] = commands.registry.resolveCommand("script")?.def.args ?? [];

    assert.deepEqual(await arg?.autocomplete?.(), ["brush"]);
  });
});

describe("applyScript", () => {
  test("writes edited variables in document order and echoes each as a prompt line", async() => {
    const { commands, writes } = withBrush();
    commands.registerVariable("tags", {
      type: "string[]",
      description: "",
      get: () => ["a"],
      set: (value) => {
        writes.push(`tags=${value.join("|")}`);
      }
    });

    const result = await save(
      commands,
      "theme = light\ntags = b \"c d\"\n[brush]\nsize = 4\nghost = true\nlabel = \"big one\""
    );

    assert.deepEqual(result, { ok: true, applied: 4 });
    assert.deepEqual(writes, ["theme=light", "tags=b|c d", "size=4", "label=big one"]);
    assert.deepEqual(transcript(commands), [
      "echo: theme light",
      "echo: tags b \"c d\"",
      "echo: brush.size 4",
      "echo: brush.label \"big one\""
    ]);
  });

  test("an unedited script writes nothing and leaves nothing to revert", async() => {
    const { commands, writes } = withBrush();

    const result = await save(commands, commands.editScript().text);

    assert.deepEqual(result, { ok: true, applied: 0 });
    assert.deepEqual(writes, []);
    assert.deepEqual(await run(commands, "/revert"), ["info: Nothing to revert"]);
  });

  test("a rejected value restores the variables already written and keeps nothing to revert", async() => {
    const { commands, writes } = withBrush();

    const result = await save(commands, "theme = light\n[brush]\nmode = replace\nlabel = renamed\nsize = 40");

    const error = "Script not applied: brush.size rejected \"40\"";
    assert.deepEqual(result, { ok: false, error });
    assert.deepEqual(writes, [
      "theme=light",
      "mode=replace",
      "label=renamed",
      "label=main brush",
      "mode=build",
      "theme=dark"
    ]);
    assert.deepEqual(transcript(commands), [`error: ${error}`]);
    assert.deepEqual(await run(commands, "/revert"), ["info: Nothing to revert"]);
  });

  test("a rollback names the variables it could not restore", async() => {
    const { commands } = withBrush();
    let mode = "build";
    commands.registerNamespace("pen").registerVariable("mode", {
      type: "string",
      description: "",
      get: () => mode,
      set: (value) => {
        if (mode === "erase") {
          return false;
        }
        mode = value;

        return undefined;
      }
    });

    const result = await save(commands, "[pen]\nmode = erase\n[brush]\nsize = 99", "pen");

    assert.deepEqual(result, {
      ok: false,
      error: "Script not applied: brush.size rejected \"99\"; could not restore pen.mode"
    });
  });

  test("a draft with diagnostics is refused before any write", async() => {
    const { commands, writes } = withBrush();

    assert.deepEqual(await save(commands, "theme = light\nsize"), {
      ok: false,
      error: "The script has 1 error"
    });
    assert.deepEqual(writes, []);
    assert.deepEqual(transcript(commands), []);
  });

  test("/revert restores a whole save in one step, skipping variables unregistered since", async() => {
    const { commands, brush } = withBrush();
    const penNamespace = commands.registerNamespace("pen");
    const pen = bindVariables(penNamespace, { width: 1 });
    await save(commands, "[pen]\nwidth = 2");
    await save(commands, "[brush]\nsize = 5\nmode = replace\n[pen]\nwidth = 3");
    penNamespace.unregister();

    assert.deepEqual(await run(commands, "/revert", "/revert"), [
      "info: Reverted script (brush.size 5, brush.mode replace, pen.width 3)",
      "error: Skipped script (pen.width 2): its variables are no longer registered",
      "info: Nothing to revert"
    ]);
    assert.equal(brush.size, 1);
    assert.equal(brush.mode, "build");
    assert.equal(pen.width, 3);
  });
});
