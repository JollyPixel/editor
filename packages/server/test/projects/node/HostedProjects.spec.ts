// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { Project } from "#src/project/node/Project.ts";
import { DEFAULT_ACCESS } from "#src/project/node/ProjectAccess.ts";
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { ProjectUnavailableError } from "#src/projects/node/errors/ProjectUnavailableError.ts";
import { HostedProjects } from "#src/projects/node/HostedProjects.ts";
import { ProjectList } from "#src/projects/node/ProjectList.ts";
import { ProjectsHarness } from "../../helpers/ProjectsHarness.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kCastleId = randomUUID();
const kAccount = {
  id: "alice",
  username: "Alice",
  owner: true
};

describe("HostedProjects", () => {
  test("lists a project without an id as available, leaving its file untouched", async() => {
    await using harness = await ProjectsHarness.open({ castle: undefined });
    const { join, listed, guests, description } = DEFAULT_ACCESS;

    assert.deepEqual(await harness.projects.statuses(), [
      {
        slug: "castle",
        root: harness.folder.join("castle"),
        id: null,
        access: { join, listed, guests, description },
        unavailable: null
      }
    ]);
    assert.deepEqual(JSON.parse(await fs.readFile(harness.projectFile("castle"), "utf8")), {
      version: 1
    });
  });

  test("checks a project again only once its file or its name changed", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    const { projects, opened, folder } = harness;

    await projects.statuses();
    assert.equal((await projects.statuses())[0].unavailable, null);
    assert.equal(opened.length, 1);

    await folder.writeProject("castle", { id: kCastleId, description: "Castle" });
    await projects.statuses();
    assert.equal(opened.length, 2);

    await projects.rename("castle", "keep");
    assert.deepEqual((await projects.statuses()).map(({ slug }) => slug), ["keep"]);
    assert.equal(opened.length, 3);
  });

  test("checks a project that fails to open on every listing", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId }, {
      open: () => Promise.reject(new Error("missing editor"))
    });

    for (const checks of [1, 2]) {
      const [{ unavailable }] = await harness.projects.statuses();

      assert.equal(unavailable, "missing editor");
      assert.equal(harness.opened.length, checks);
    }
  });

  test("forgets a project whose import failed, and reports why it failed", async() => {
    const outage = new Error("offline");
    let offline = false;
    await using harness = await ProjectsHarness.open({}, {
      forget: async() => {
        if (offline) {
          throw outage;
        }
      }
    });
    const { projects, folder, forgotten, log } = harness;
    function restore() {
      return projects.import("castle", kAccount, { assets: [], missing: [] });
    }

    await assert.rejects(restore(), ProjectUnavailableError);
    assert.equal(forgotten.length, 1);

    offline = true;
    await assert.rejects(restore(), ProjectUnavailableError);
    assert.deepEqual(log.errors(), [
      "project not opened",
      "project not opened",
      "failed import left data behind"
    ]);
    const { fields } = log.logs[2];
    assert.equal(fields.project, "castle");
    assert.match(String(fields.projectId), /^[\da-f-]{36}$/);
    assert.equal(fields.err, outage);
    assert.deepEqual(await fs.readdir(folder.path), []);
  });

  test("discards a failed import whose project file cannot be read", async() => {
    await using harness = await ProjectsHarness.open({}, {
      open: async(root) => {
        const project = await Project.open(root);
        await fs.writeFile(project.file.path, "{");

        return project;
      }
    });
    const { projects, folder, forgotten } = harness;

    await assert.rejects(
      projects.import("castle", kAccount, { assets: [], missing: [] }),
      ProjectUnavailableError
    );

    assert.deepEqual(forgotten, []);
    assert.deepEqual(await fs.readdir(folder.path), []);
  });

  test("unlists the projects of a list, which keeps no archived ones", async() => {
    await using folder = await TempFolder.create();
    await using projects = new HostedProjects<never>({
      registry: new ProjectList({
        file: folder.join("projects.json"),
        folder: folder.join("projects")
      }),
      openProject: (root) => Project.open(root),
      start: () => Promise.reject(new Error("unlisting starts no project")),
      forget: () => Promise.resolve(),
      logger: recordingLogger().logger
    });
    await projects.create("castle");

    assert.equal(projects.removal, "unlist");
    await assert.rejects(projects.archive("castle"), ProjectFolderError);
    assert.equal((await projects.statuses()).length, 1);

    await projects.remove("castle");
    assert.deepEqual(await projects.statuses(), []);
    await fs.access(folder.join("projects", "castle", PROJECT_FILE_PATH));
  });
});
