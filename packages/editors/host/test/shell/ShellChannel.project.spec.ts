// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type {
  ShellProject,
  ShellProjectJSON
} from "#src/shell/ShellProject.ts";
import {
  parseLaunchMessage,
  parseShellMessage
} from "#src/shell/protocol.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";

function project(
  render: string[],
  regions: string
): ShellProjectJSON {
  return {
    layers: {
      render,
      collision: []
    },
    runtimeOptions: {
      voxelmap: { regions }
    }
  };
}

function summary(
  { layerNames, runtimeOptions }: ShellProject
): unknown[] {
  return [layerNames.toJSON().render, runtimeOptions];
}

describe("ShellChannel project", () => {
  test("starts from the launch's project, then follows what the shell pushes", () => {
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const shell = shellChannel({
      port: parent,
      project: project(["World"], "y")
    });
    const received: unknown[] = [];
    const listening = new AbortController();
    shell.onProject((pushed) => {
      received.push(summary(pushed));
    }, listening.signal);

    function post(
      pushed: unknown
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source: parent,
        origin: SHELL_ORIGIN,
        data: {
          type: "jolly-project",
          project: pushed
        }
      }));
    }

    post(project(["World", "UI"], "xy"));
    post({ layers: "World" });
    listening.abort();
    post(project([], "off"));

    assert.deepEqual(received, [
      [["World"], { voxelmap: { regions: "y" } }],
      [["World", "UI"], { voxelmap: { regions: "xy" } }]
    ]);
  });

  test("starts from the defaults when the launch carries no project", () => {
    const shell = shellChannel();
    const received: unknown[] = [];
    shell.onProject((pushed) => {
      received.push(summary(pushed));
    }, new AbortController().signal);

    assert.deepEqual(received, [[[], {}]]);
  });

  test("drops an invalid launch project without dropping the launch", () => {
    const launch = parseLaunchMessage({
      type: "jolly-launch",
      target: "map",
      project: { layers: { render: [1] } }
    });
    const pushed = parseShellMessage({
      type: "jolly-project",
      project: project(["World"], "off")
    });

    assert.equal(launch?.target, "map");
    assert.equal(launch?.project, undefined);
    assert.equal(pushed?.type, "jolly-project");
  });
});
