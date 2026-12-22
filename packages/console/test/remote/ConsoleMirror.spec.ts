// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CommandConsole,
  RemoteValueMissingError
} from "#src/index.ts";
import { complete } from "#src/search/complete.ts";
import { run } from "../helpers/execution/run.ts";
import {
  bindVariables,
  registerBroken,
  stubCommands
} from "../helpers/registry/stubs.ts";
import {
  bridge,
  until
} from "../helpers/remote/bridge.ts";

describe("ConsoleMirror commands", () => {
  test("run in the frame and stream their output, failures included", async(context) => {
    const { shell, brush } = await bridge(context);

    assert.deepEqual(await run(shell, "/brush.grow 3", "/brush.fail"), [
      "info: brush size 4",
      "error: clamped",
      "error: brush is busy"
    ]);
    assert.equal(brush.size, 4);
    await until(() => shell.registry.resolveVariable("brush.size")?.def.get() === 4);
  });

  test("are not sent with an already-aborted signal", async(context) => {
    const { shell, brush } = await bridge(context);
    const command = shell.registry.resolveCommand("brush.grow");

    await assert.rejects(async() => command?.def.execute({ delta: 3 }, {
      print: () => undefined,
      error: () => undefined,
      signal: AbortSignal.abort()
    }), /cancelled/);
    assert.equal(brush.size, 1);
  });

  test("ask the frame for argument completions", async(context) => {
    const { shell } = await bridge(context);

    const list = await complete("/brush.pick ", 12, shell.registry);

    assert.deepEqual(list.items.map((item) => item.label), ["grass", "stone"]);
  });

  test("/revert undoes frame commands and variable writes in the frame", async(context) => {
    const { shell, brush } = await bridge(context);
    await run(shell, "/brush.grow 3", "brush.size 10", "brush.weights 3 4.5");
    assert.deepEqual(brush.weights, [3, 4.5]);

    assert.deepEqual(await run(shell, "/revert 3"), [
      "info: Reverted brush.weights 3 4.5",
      "info: Reverted brush.size 10",
      "info: Reverted /brush.grow 3"
    ]);
    assert.equal(brush.size, 1);
    assert.deepEqual(brush.weights, [1, 2]);
    await until(() => shell.registry.resolveVariable("brush.size")?.def.get() === 1);
  });

  test("the frame refuses to revert a command replaced since it ran", async(context) => {
    const { frame, shell } = await bridge(context);
    const reverted: string[] = [];
    const tools = frame.registerNamespace("tools");
    function registerMark(): void {
      tools.registerCommand("mark", {
        description: "",
        execute: () => () => {
          reverted.push("mark");
        }
      });
    }
    registerMark();
    await until(() => shell.registry.resolveCommand("tools.mark") !== undefined);
    await run(shell, "/tools.mark");
    registerMark();

    assert.deepEqual(await run(shell, "/revert"), [
      "error: Could not revert /tools.mark: /tools.mark can no longer be reverted"
    ]);
    assert.deepEqual(reverted, []);
  });
});

describe("ConsoleMirror variables", () => {
  test("are written in the frame and print the value read back", async(context) => {
    const { shell, brush } = await bridge(context);

    assert.deepEqual(
      await run(shell, "brush.size 99", "brush.size -1", "brush.mode replace", "brush.weights 3 4.5"),
      [
        "info: 16",
        "error: brush.size rejected \"-1\"",
        "error: mode is locked",
        "info: 3 4.5"
      ]
    );
    assert.equal(brush.size, 16);
  });

  test("refresh when the console opens", async(context) => {
    const { shell, brush } = await bridge(context);
    const size = shell.registry.resolveVariable("brush.size");

    brush.size = 7;
    shell.emit("opened");
    await until(() => size?.def.get() === 7);

    assert.equal(shell.registry.resolveVariable("brush.size"), size);
  });

  test("have no value while their frame getter throws", async(context) => {
    const { frame, shell } = await bridge(context);

    registerBroken(frame.registerNamespace("probe"), "ready");
    await until(() => shell.registry.resolveVariable("probe.ready") !== undefined);

    assert.throws(
      () => shell.registry.resolveVariable("probe.ready")?.def.get(),
      RemoteValueMissingError
    );
    assert.equal(shell.registry.resolveVariable("brush.size")?.def.get(), 1);
  });
});

describe("ConsoleMirror namespaces", () => {
  test("follow the frame's, without its root commands", async(context) => {
    const { frame, shell } = await bridge(context);
    assert.equal(shell.registry.namespace("brush")?.description, "Voxel brush");
    assert.equal(shell.registry.resolveCommand("frame-only"), undefined);

    const layers = frame.registerNamespace("layers");
    stubCommands(layers, { add: "" });
    await until(() => shell.registry.resolveCommand("layers.add") !== undefined);
    layers.unregister();
    await until(() => shell.registry.namespace("layers") === undefined);

    assert.ok(shell.registry.namespace("brush"));
  });

  test("keep their full address when nested, beside the shell's own", async(context) => {
    const local = new CommandConsole();
    local.registerNamespace("pixelart.local");
    const { frame, shell, conflicts } = await bridge(context, { shell: local });

    const keybinds = bindVariables(frame.registerNamespace("pixelart.keybinds"), { undo: "mod+z" });
    await until(() => shell.registry.resolveVariable("pixelart.keybinds.undo") !== undefined);

    assert.deepEqual(await run(shell, "pixelart.keybinds.undo mod+u"), ["info: mod+u"]);
    assert.equal(keybinds.undo, "mod+u");
    assert.deepEqual(conflicts, []);
  });

  test("leave alone the ones the shell already owns, reporting each once", async(context) => {
    const local = new CommandConsole();
    bindVariables(local.registerNamespace("brush"), { size: 42 });
    const { frame, shell, mirror, conflicts } = await bridge(context, { shell: local });
    await until(() => conflicts.length > 0);

    frame.registerNamespace("layers");
    await until(() => shell.registry.namespace("layers") !== undefined);
    mirror.active = false;
    mirror.active = true;

    assert.deepEqual(conflicts, ["brush"]);
    assert.equal(shell.registry.resolveVariable("brush.size")?.def.get(), 42);
  });
});
