// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import {
  PORTS,
  RunMode
} from "@jolly-pixel/e2e";
import { ServerSettings } from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { devEnvironment } from "../../../vite/project/devProjects.ts";
import {
  createTempDir,
  removeTempDir
} from "../../helpers/tempDir.ts";

// CONSTANTS
const kServe = new RunMode(
  {
    command: "serve",
    mode: "development"
  },
  { port: PORTS.studio }
);
const kE2E = new RunMode(
  {
    command: "serve",
    mode: "e2e"
  },
  { port: PORTS.studio }
);

describe("devEnvironment", () => {
  let root: string;

  before(async() => {
    root = await createTempDir("studio-dev-projects-");
  });

  after(async() => {
    await removeTempDir(root);
  });

  test("hosts a projects folder holding a starter project, then leaves the folder as it is", async() => {
    const studio = path.join(root, "first");
    await fs.mkdir(studio);

    const env = await devEnvironment({}, kServe, studio);
    const starter = path.join(studio, "projects", "playground");
    await fs.rm(path.join(starter, PROJECT_FILE_PATH));
    await devEnvironment({}, kServe, studio);

    assert.equal(ServerSettings.parse(env).hostsFolder, true);
    assert.deepEqual(await fs.readdir(path.join(starter, ".jollypixel")), []);
  });

  test("keeps one project in e2e mode or when the environment picks the hosting", async() => {
    const studio = path.join(root, "second");
    await fs.mkdir(studio);
    const single = { JOLLY_PROJECT: "mine" };
    const folder = { JOLLY_PROJECTS: "elsewhere" };
    const blank = { JOLLY_PROJECT: "" };

    assert.deepEqual(await devEnvironment({}, kE2E, studio), {});
    assert.equal(await devEnvironment(single, kServe, studio), single);
    assert.equal(await devEnvironment(folder, kServe, studio), folder);
    assert.equal(await devEnvironment(blank, kServe, studio), blank);
    assert.deepEqual(await fs.readdir(studio), []);
  });
});
