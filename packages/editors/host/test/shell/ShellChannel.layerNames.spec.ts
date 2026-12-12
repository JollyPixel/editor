// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { LayerNamesJSON } from "#src/shell/LayerNames.ts";
import {
  parseLaunchMessage,
  parseShellMessage
} from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

describe("ShellChannel layer names", () => {
  test("starts from the launch's layer names, then follows those the shell pushes", () => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({
      port: parent,
      layerNames: {
        render: ["World"],
        collision: []
      }
    });
    const received: LayerNamesJSON[] = [];
    const listening = new AbortController();
    shell.onLayerNames((names) => {
      received.push(names.toJSON());
    }, listening.signal);

    function post(
      layerNames: unknown
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        data: {
          type: "jolly-layer-names",
          layerNames
        }
      }));
    }

    post({ render: ["World", "UI"], collision: ["Players"] });
    post({ render: "World" });
    listening.abort();
    post({ render: [], collision: [] });

    assert.deepEqual(received, [
      { render: ["World"], collision: [] },
      { render: ["World", "UI"], collision: ["Players"] }
    ]);
  });

  test("starts with no names when the launch carries none", () => {
    const shell = shellChannel();
    const received: LayerNamesJSON[] = [];
    shell.onLayerNames((names) => {
      received.push(names.toJSON());
    }, new AbortController().signal);

    assert.deepEqual(received, [{ render: [], collision: [] }]);
  });

  test("drops invalid launch layer names without dropping the launch", () => {
    const launch = parseLaunchMessage({
      type: "jolly-launch",
      target: "map",
      layerNames: { render: [1] }
    });
    const pushed = parseShellMessage({
      type: "jolly-layer-names",
      layerNames: { render: ["World"], collision: [] }
    });

    assert.equal(launch?.layerNames, undefined);
    assert.equal(pushed?.type, "jolly-layer-names");
  });
});
