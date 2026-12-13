// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  parseSnapshotReply,
  type ShellMessage
} from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel snapshots", () => {
  test("answers each snapshot request on the port it came with", async() => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({ port: parent });
    async function ask(
      size: number
    ): Promise<unknown> {
      const { port1, port2 } = new MessageChannel();
      const answered = Promise.withResolvers<unknown>();
      port1.addEventListener("message", (event) => answered.resolve(event.data), { once: true });
      port1.start();
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        ports: [port2],
        data: { type: "jolly-snapshot", size, timeoutMs: 1_000 } satisfies ShellMessage
      }));
      const data = await answered.promise;
      port1.close();

      return parseSnapshotReply(data);
    }

    const early = await ask(256);
    const listening = new AbortController();
    const asked: unknown[] = [];
    shell.onSnapshot(async(request) => {
      asked.push(request);
      if (request.size > 1_000) {
        throw new Error("Too large");
      }

      return new Uint8Array([1, 2, 3]);
    }, listening.signal);
    const taken = await ask(256);
    const refused = await ask(2_000);
    listening.abort();
    const afterwards = await ask(256);

    assert.deepEqual(early, { error: "This editor is not ready to take a snapshot yet.", result: null });
    assert.deepEqual(taken, { error: null, result: new Uint8Array([1, 2, 3]) });
    assert.deepEqual(refused, { error: "Too large", result: null });
    assert.deepEqual(afterwards, early);
    assert.deepEqual(asked, [{ size: 256, timeoutMs: 1_000 }, { size: 2_000, timeoutMs: 1_000 }]);
  });
});
