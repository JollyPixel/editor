// Import Node.js Dependencies
import {
  after,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { STATE_DIRECTORY } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { ArchivedProjects } from "#src/projects/node/ArchivedProjects.ts";
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { UnknownArchiveError } from "#src/projects/node/errors/UnknownArchiveError.ts";
import { ProjectFolders } from "../../helpers/projectFolders.ts";

describe("ArchivedProjects", () => {
  const folders = new ProjectFolders();

  after(() => folders.remove());

  test("moves a project out of its folder and back under another name", async() => {
    const castleId = randomUUID();
    const folder = await folders.create({ castle: castleId });
    const archives = new ArchivedProjects(folder);
    const root = path.join(folder, "castle");
    await fs.writeFile(path.join(root, "map.json"), "{}");

    await archives.archive({ slug: "castle", root });

    const [archive] = await archives.list();
    assert.deepEqual(
      [archive.slug, archive.projectId, archive.expiresAt],
      ["castle", castleId, null]
    );
    await assert.rejects(fs.access(root));

    await archives.restore(archive, "keep");

    assert.equal(await fs.readFile(path.join(folder, "keep", "map.json"), "utf8"), "{}");
    assert.deepEqual(await archives.records(), []);
  });

  test("refuses to restore over an existing folder, keeping the archived project", async() => {
    const folder = await folders.create({ castle: randomUUID(), forest: randomUUID() });
    const archives = new ArchivedProjects(folder);
    await archives.archive({
      slug: "castle",
      root: path.join(folder, "castle")
    });
    const [archive] = await archives.list();

    await assert.rejects(archives.restore(archive, "forest"), ProjectFolderError);
    await assert.rejects(archives.restore(archive, "../moon"), ProjectFolderError);

    assert.deepEqual(await archives.list(), [archive]);
  });

  test("leaves no record of a project that could not move", async() => {
    const folder = await folders.create({});
    const archives = new ArchivedProjects(folder);

    await assert.rejects(archives.remove({
      slug: "castle",
      root: path.join(folder, "castle")
    }));

    assert.deepEqual(await archives.records(), []);
  });

  test("hides a record without its project, as a crash before the move leaves", async() => {
    const folder = await folders.create({ castle: randomUUID() });
    const archives = new ArchivedProjects(folder);
    const root = path.join(folder, "castle");
    await archives.remove({ slug: "castle", root });
    const [archive] = await archives.list();
    await fs.rename(archives.root(archive), root);

    assert.deepEqual(await archives.list(), []);
    await assert.rejects(archives.find(archive.id), UnknownArchiveError);
    assert.deepEqual(await archives.records(), [archive]);
  });

  test("restores a project whose archive folder holds a stray file", async() => {
    const folder = await folders.create({ castle: randomUUID() });
    const archives = new ArchivedProjects(folder);
    await archives.archive({ slug: "castle", root: path.join(folder, "castle") });
    const [archive] = await archives.list();
    await fs.writeFile(path.join(path.dirname(archives.root(archive)), ".DS_Store"), "");

    await archives.restore(archive, "castle");

    await fs.access(path.join(folder, "castle"));
    assert.deepEqual(await archives.records(), []);
  });

  test("lists past a record that cannot be read, logging it, but answers no question on ids", async(t) => {
    const logged = t.mock.method(console, "error", () => undefined);
    const folder = await folders.create({});
    const stray = path.join(folder, STATE_DIRECTORY, "archives", "stray");
    await fs.mkdir(stray, { recursive: true });
    await fs.writeFile(path.join(stray, "archive.json"), "{");

    const archives = new ArchivedProjects(folder);

    assert.deepEqual(await archives.list(), []);
    assert.equal(logged.mock.callCount(), 1);
    await assert.rejects(archives.holds(randomUUID()), ProjectFolderError);
  });
});
