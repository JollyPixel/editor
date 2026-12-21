// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { ShellMessage } from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel follows", () => {
  test("hands each listener the person followed now, then every change", () => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({
      port: parent,
      followPeer: "ada"
    });
    const first: Array<string | null> = [];
    const second: Array<string | null> = [];

    function post(
      personId: string | null
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        data: { type: "jolly-follow-peer", personId } satisfies ShellMessage
      }));
    }

    const listening = new AbortController();
    shell.onFollowPeer((personId) => first.push(personId), listening.signal);
    post("bob");
    listening.abort();
    post(null);
    shell.onFollowPeer((personId) => second.push(personId), new AbortController().signal);

    assert.deepEqual(first, ["ada", "bob"]);
    assert.deepEqual(second, [null]);
  });

  test("tells the shell whether the editor mirrors, and whom to watch in-eye", () => {
    const posted: unknown[] = [];
    const shell = shellChannel({
      port: {
        postMessage: (message: unknown) => {
          posted.push(message);
        }
      }
    });

    shell.reportMirrored(true);
    shell.startInEye("ada");

    assert.deepEqual(posted, [
      { type: "jolly-view-mirrored", mirrored: true },
      { type: "jolly-in-eye", personId: "ada" }
    ]);
  });
});
