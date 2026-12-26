// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { golemLauncher } from "#src/bin/golemLauncher.ts";

test("golemLauncher starts the entry again with the folders and Node.js switch it was given", () => {
  const folders = { projectRoot: "/game", scriptsDir: "/game/scripts" };
  const runAsNode = { ELECTRON_RUN_AS_NODE: "1" };

  assert.deepEqual(golemLauncher("/app/golem.js", folders, { ...runAsNode, PATH: "/bin" }), {
    command: process.execPath,
    args: ["/app/golem.js", "--project", "/game", "--scripts", "/game/scripts"],
    env: runAsNode
  });
  assert.deepEqual(golemLauncher("/app/golem.js", {}, { PATH: "/bin" }), {
    command: process.execPath,
    args: ["/app/golem.js"],
    env: {}
  });
});
