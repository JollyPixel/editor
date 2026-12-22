// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { run } from "../helpers/execution/run.ts";
import {
  bridge,
  until
} from "../helpers/remote/bridge.ts";

describe("ConsoleMirror lifecycle", () => {
  test("an inactive mirror registers nothing until it is activated", async(context) => {
    const { shell, mirror } = await bridge(context, { active: false });
    await setImmediate();
    assert.equal(shell.registry.namespace("brush"), undefined);

    mirror.active = true;
    await until(() => shell.registry.resolveVariable("brush.size")?.def.get() === 1);
  });

  test("deactivating removes the namespaces and cancels a running command", async(context) => {
    const { frame, shell, brush, mirror } = await bridge(context);
    let closes = 0;
    frame.on("close-requested", () => closes++);
    shell.on("close-requested", () => closes++);

    const running = run(shell, "/brush.wait");
    await setImmediate();
    mirror.active = false;

    assert.deepEqual(await running, ["error: /brush.wait was cancelled"]);
    await until(() => brush.aborted);
    await setImmediate();
    assert.equal(shell.registry.namespace("brush"), undefined);
    assert.equal(closes, 0);
  });

  test("closing cancels a command the frame never answered", async(context) => {
    const { shell, server, mirror } = await bridge(context);
    server.close();

    const running = run(shell, "/brush.grow 1");
    mirror.close();

    assert.deepEqual(await running, ["error: /brush.grow was cancelled"]);
  });

  test("closes the shell console when the frame asks, only while active", async(context) => {
    const { frame, shell, mirror, port } = await bridge(context);
    let closes = 0;
    shell.on("close-requested", () => closes++);

    frame.close();
    await until(() => closes === 1);

    mirror.active = false;
    let received = false;
    port.addEventListener("message", ({ data }) => {
      received ||= data.type === "close";
    });
    frame.close();
    await until(() => received);
    assert.equal(closes, 1);
  });

  test("closes both consoles after a closeOnExecute command", async(context) => {
    const { frame, shell } = await bridge(context);
    const events: string[] = [];
    frame.on("close-requested", () => events.push("frame"));
    shell.on("close-requested", () => events.push("shell"));
    const running = Promise.withResolvers<void>();
    frame.registerNamespace("dialog").registerCommand("show", {
      description: "",
      closeOnExecute: true,
      execute: () => running.promise
    });
    await until(() => shell.registry.namespace("dialog") !== undefined);

    const submitted = shell.submit("/dialog.show");
    await setImmediate();
    assert.deepEqual(events, []);

    running.resolve();
    await submitted;
    assert.deepEqual(events, ["frame", "shell"]);
  });
});
