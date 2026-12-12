// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  parseProfileCaptureReply,
  type ShellMessage
} from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel profile captures", () => {
  test("answers each capture request on the port it came with", async() => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({ port: parent });
    async function ask(
      frames: number
    ): Promise<unknown> {
      const { port1, port2 } = new MessageChannel();
      const answered = Promise.withResolvers<unknown>();
      port1.addEventListener("message", (event) => answered.resolve(event.data), { once: true });
      port1.start();
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        ports: [port2],
        data: { type: "jolly-profile-capture", frames, timeoutMs: 1_000 } satisfies ShellMessage
      }));
      const data = await answered.promise;
      port1.close();

      return parseProfileCaptureReply(data);
    }

    const early = await ask(30);
    const listening = new AbortController();
    const asked: unknown[] = [];
    shell.onProfileCapture(async(request) => {
      asked.push(request);
      if (request.frames > 100) {
        throw new Error("Too many frames");
      }

      return { frames: request.frames };
    }, listening.signal);
    const captured = await ask(30);
    const refused = await ask(300);
    listening.abort();

    assert.deepEqual(early, { error: "This editor is not ready to profile yet.", capture: null });
    assert.deepEqual(captured, { error: null, capture: { frames: 30 } });
    assert.deepEqual(refused, { error: "Too many frames", capture: null });
    assert.deepEqual(asked, [{ frames: 30, timeoutMs: 1_000 }, { frames: 300, timeoutMs: 1_000 }]);
  });
});
