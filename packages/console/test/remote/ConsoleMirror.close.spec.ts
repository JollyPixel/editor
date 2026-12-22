// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  CommandConsole,
  ConsoleMirror,
  ConsoleServer
} from "#src/index.ts";

const closers: Array<() => void> = [];

async function until(
  predicate: () => boolean
): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) {
      return;
    }
    await setImmediate();
  }
  assert.fail("condition never held");
}

function bridge() {
  const frame = new CommandConsole();
  const shell = new CommandConsole();
  const { port1, port2 } = new MessageChannel();
  const server = new ConsoleServer(frame, port1);
  const mirror = new ConsoleMirror(port2, shell);
  closers.push(() => {
    mirror.close();
    server.close();
  });
  mirror.active = true;

  return {
    frame,
    shell,
    mirror,
    port: port2
  };
}

describe("ConsoleMirror close", () => {
  afterEach(() => {
    for (const close of closers.splice(0)) {
      close();
    }
  });

  test("closes the shell console when the frame asks, only while active", async() => {
    const { frame, shell, mirror, port } = bridge();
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

  test("closes both consoles after a closeOnExecute command", async() => {
    const { frame, shell } = bridge();
    const events: string[] = [];
    frame.on("close-requested", () => events.push("frame"));
    shell.on("close-requested", () => events.push("shell"));
    const running = Promise.withResolvers<void>();
    frame.registerNamespace("dialog").registerCommand("show", {
      description: "Show the dialog",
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

  test("a cancelled closeOnExecute command closes nothing", async() => {
    const { frame, shell, mirror } = bridge();
    let closes = 0;
    frame.on("close-requested", () => closes++);
    shell.on("close-requested", () => closes++);
    let started = false;
    let aborted = false;
    frame.registerNamespace("dialog").registerCommand("show", {
      description: "Show the dialog",
      closeOnExecute: true,
      execute: (_args, ctx) => new Promise<void>((resolve) => {
        started = true;
        ctx.signal.addEventListener("abort", () => {
          aborted = true;
          resolve();
        });
      })
    });
    await until(() => shell.registry.namespace("dialog") !== undefined);

    const submitted = shell.submit("/dialog.show");
    await until(() => started);
    mirror.active = false;
    await submitted;
    await until(() => aborted);
    await setImmediate();

    assert.equal(closes, 0);
  });
});
