// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel visibility", () => {
  test("starts from the launch's visibility, then follows the changes the shell pushes", () => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({
      port: parent,
      visible: false
    });
    const received: boolean[] = [];
    const listening = new AbortController();
    shell.onVisibility((visible) => received.push(visible), listening.signal);

    function post(
      visible: unknown
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        data: {
          type: "jolly-visibility",
          visible
        }
      }));
    }

    post(true);
    post(true);
    post("hidden");
    post(false);
    listening.abort();
    post(true);

    assert.deepEqual(received, [false, true, false]);
  });
});
