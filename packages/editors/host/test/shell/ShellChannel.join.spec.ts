// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { ShellMessage } from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel joins", () => {
  test("hands the person of the launch to the first listener, then the shell's later ones", () => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({
      port: parent,
      joinPeer: "ada"
    });
    const joined: string[] = [];

    function post(
      personId: string
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        data: { type: "jolly-join-peer", personId } satisfies ShellMessage
      }));
    }

    const listening = new AbortController();
    shell.onJoinPeer((personId) => joined.push(personId), listening.signal);
    post("bob");
    listening.abort();
    post("carol");
    shell.onJoinPeer((personId) => joined.push(personId), new AbortController().signal);

    assert.deepEqual(joined, ["ada", "bob"]);
  });
});
