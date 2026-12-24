// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import {
  PORTS,
  RunMode
} from "@jolly-pixel/e2e";
import { ServerSettings } from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { devEnvironment } from "../../../vite/project/devProjects.ts";
import { TempDir } from "../../helpers/tempDir.ts";

function serve(
  mode: string
): RunMode {
  return new RunMode({ command: "serve", mode }, { port: PORTS.studio });
}

describe("devEnvironment", () => {
  test("hosts a projects folder holding a starter project, then leaves the folder as it is", async() => {
    await using studio = await TempDir.create();

    const env = await devEnvironment({}, serve("development"), studio.root);
    await fs.rm(studio.path("projects", "playground", PROJECT_FILE_PATH));
    await devEnvironment({}, serve("development"), studio.root);

    assert.equal(ServerSettings.parse(env).hostsFolder, true);
    assert.deepEqual(
      await fs.readdir(studio.path("projects", "playground", ".jollypixel")),
      []
    );
  });

  test("keeps one project in e2e mode or when the environment picks the hosting", async() => {
    await using studio = await TempDir.create();

    assert.deepEqual(await devEnvironment({}, serve("e2e"), studio.root), {});
    for (const env of [
      { JOLLY_PROJECT: "mine" },
      { JOLLY_PROJECTS: "elsewhere" },
      { JOLLY_PROJECT: "" }
    ]) {
      assert.equal(await devEnvironment(env, serve("development"), studio.root), env);
    }
    assert.deepEqual(await fs.readdir(studio.root), []);
  });
});
