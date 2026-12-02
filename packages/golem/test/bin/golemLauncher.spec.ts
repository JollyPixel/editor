// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { golemLauncher } from "#src/bin/golemLauncher.ts";

// CONSTANTS
const kEntry = "/app/jolly-golem.js";

describe("golemLauncher", () => {
  test("starts the entry again with the same folders and the app's Node.js switch", () => {
    const launcher = golemLauncher(
      kEntry,
      {
        projectRoot: "/game",
        scriptsDir: "/game/scripts"
      },
      {
        ELECTRON_RUN_AS_NODE: "1",
        PATH: "/usr/bin"
      }
    );

    assert.deepEqual(launcher, {
      command: process.execPath,
      args: [kEntry, "--project", "/game", "--scripts", "/game/scripts"],
      env: {
        ELECTRON_RUN_AS_NODE: "1"
      }
    });
  });

  test("leaves out the folders and the switch it was not given", () => {
    const launcher = golemLauncher(kEntry, {}, {
      PATH: "/usr/bin"
    });

    assert.deepEqual(launcher, {
      command: process.execPath,
      args: [kEntry],
      env: {}
    });
  });
});
