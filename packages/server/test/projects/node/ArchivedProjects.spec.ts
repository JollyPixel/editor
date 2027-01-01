// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import { STATE_DIRECTORY } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { ArchivedProjects } from "#src/projects/node/ArchivedProjects.ts";
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { UnknownArchiveError } from "#src/projects/node/errors/UnknownArchiveError.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("ArchivedProjects", () => {
  test("moves a project out of its folder and back under a free name", async() => {
    await using folder = await TempFolder.create();
    const archives = new ArchivedProjects(folder.path);
    const projectId = randomUUID();
    await folder.writeProject("forest");
    const root = await folder.writeProject("castle", { id: projectId });
    await folder.write("castle/map.json", "{}");

    await archives.archive({ slug: "castle", root });

    const [archive] = await archives.list();
    assert.partialDeepStrictEqual(archive, {
      slug: "castle",
      projectId,
      expiresAt: null
    });
    await assert.rejects(fs.access(root));

    for (const slug of ["forest", "../moon"]) {
      await assert.rejects(archives.restore(archive, slug), ProjectFolderError, slug);
    }
    assert.deepEqual(await archives.list(), [archive]);

    await fs.writeFile(path.join(path.dirname(archives.root(archive)), ".DS_Store"), "");
    await archives.restore(archive, "keep");

    assert.equal(await fs.readFile(folder.join("keep", "map.json"), "utf8"), "{}");
    assert.deepEqual((await archives.records()).readable, []);
  });

  test("leaves no record of a project that could not move", async() => {
    await using folder = await TempFolder.create();
    const archives = new ArchivedProjects(folder.path);

    await assert.rejects(archives.remove({
      slug: "castle",
      root: folder.join("castle")
    }));

    assert.deepEqual((await archives.records()).readable, []);
  });

  test("hides a record without its project, as a crash before the move leaves", async() => {
    await using folder = await TempFolder.create();
    const archives = new ArchivedProjects(folder.path);
    const root = await folder.writeProject("castle");
    await archives.remove({ slug: "castle", root });
    const [archive] = await archives.list();
    await fs.rename(archives.root(archive), root);

    assert.deepEqual(await archives.list(), []);
    await assert.rejects(archives.find(archive.id), UnknownArchiveError);
    assert.deepEqual((await archives.records()).readable, [archive]);
  });

  test("lists past a record that cannot be read, reporting it, but answers no question on ids", async() => {
    await using folder = await TempFolder.create();
    await folder.write(`${STATE_DIRECTORY}/archives/stray/archive.json`, "{");
    const archives = new ArchivedProjects(folder.path);

    assert.deepEqual(await archives.list(), []);
    const { readable, unreadable } = await archives.records();
    assert.deepEqual(readable, []);
    assert.deepEqual(unreadable.map(({ id }) => id), ["stray"]);
    assert.ok(unreadable[0].error instanceof ProjectFolderError);
    await assert.rejects(archives.holds(randomUUID()), ProjectFolderError);
  });
});
