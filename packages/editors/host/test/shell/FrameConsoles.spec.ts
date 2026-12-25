// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CommandConsole,
  ConsoleServer
} from "@jolly-pixel/console";

// Import Internal Dependencies
import { FrameConsoles } from "#src/shell/FrameConsoles.ts";
import { captureLogs } from "../helpers/logs.ts";

function setup(
  context: TestContext
) {
  const commands = new CommandConsole();
  const logs = captureLogs();
  const frames = new FrameConsoles({
    commands,
    logger: logs.logger
  });

  return {
    commands,
    logs,
    frames,
    connect: (frame: string, namespace: string) => {
      const editor = new CommandConsole();
      editor.registerNamespace(namespace);
      const { port1, port2 } = new MessageChannel();
      const server = new ConsoleServer(editor, port1);
      const disconnect = frames.connect(frame, port2);
      context.after(() => {
        disconnect();
        server.close();
      });

      return disconnect;
    },
    shows: (...expected: string[]) => context.waitFor(() => {
      const shown = Array.from(commands.registry.namespaces(), ({ name }) => name);
      assert.deepEqual(shown, expected);
    }, { interval: 1 })
  };
}

describe("FrameConsoles", () => {
  test("shows the namespaces of the focused frame only", async(t) => {
    const { frames, connect, shows } = setup(t);
    connect("map", "brush");
    connect("sprite", "keybind");

    frames.focus("map");
    await shows("brush");
    frames.focus("sprite");
    await shows("keybind");
    frames.focus(null);
    await shows();
  });

  test("attaches a focused frame when it connects, replaces it on reconnection, drops it after", async(t) => {
    const { frames, connect, shows } = setup(t);

    frames.focus("map");
    const first = connect("map", "brush");
    await shows("brush");
    const second = connect("map", "layers");
    first();
    await shows("layers");
    frames.focus(null);
    await shows();
    frames.focus("map");
    await shows("layers");
    second();
    await shows();
  });

  test("warns when a frame namespace is hidden by the shell", async(t) => {
    const { commands, logs, frames, connect } = setup(t);
    commands.registerNamespace("brush");

    frames.focus("map");
    connect("map", "brush");
    await t.waitFor(() => assert.equal(logs.lines.length, 1), { interval: 1 });

    assert.match(logs.lines[0], /editor namespace hidden by the shell/);
    assert.deepEqual(logs.metas, [
      {
        frame: "map",
        namespace: "brush"
      }
    ]);
  });
});
