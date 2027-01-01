// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  afterEach,
  beforeEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import { readAssetArchive } from "@jolly-pixel/asset-server";
import { STATE_DIRECTORY } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { ARCHIVE_RETENTION_DAYS } from "#src/projects/api.ts";
import { ProjectsHarness } from "../../helpers/ProjectsHarness.ts";

// CONSTANTS
const kStart = Date.parse("2026-12-17T00:00:00.000Z");
const kDayMs = 24 * 60 * 60_000;
const kCastleId = randomUUID();
const kBrokenId = randomUUID();

function pass(
  days: number
): void {
  mock.timers.setTime(Date.now() + days * kDayMs);
}

describe("HostedArchives", () => {
  beforeEach(() => {
    mock.timers.enable({
      apis: ["Date"],
      now: kStart
    });
  });

  afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
  });

  test("removes a deleted project for good once its retention ends", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    const { projects, forgotten } = harness;
    const { archives } = projects;
    await projects.remove("castle");

    pass(ARCHIVE_RETENTION_DAYS - 1);
    await archives.purge();
    assert.equal((await archives.list()).length, 1);
    assert.deepEqual(forgotten, []);

    pass(1);
    await archives.purge();
    assert.deepEqual(await archives.list(), []);
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("keeps an archived project until it is deleted, which starts the retention once", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    const { archives } = harness.projects;
    await harness.projects.archive("castle");
    pass(365);
    await archives.purge();
    const [archive] = await archives.list();
    assert.equal(archive.expiresAt, null);

    await archives.expire(archive.id);
    pass(5);
    await archives.expire(archive.id);

    assert.equal(
      (await archives.list())[0].expiresAt,
      new Date(kStart + (365 + ARCHIVE_RETENTION_DAYS) * kDayMs).toISOString()
    );
  });

  test("remembers the members of a removed project while a copy holds its id", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId, copy: kCastleId });
    const { projects, forgotten } = harness;
    const { archives } = projects;
    await projects.remove("castle");
    await projects.archive("copy");
    pass(ARCHIVE_RETENTION_DAYS);

    await archives.purge();
    assert.deepEqual(forgotten, []);

    const [copy] = await archives.list();
    await archives.restore(copy.id, "copy");
    await projects.remove("copy");
    pass(ARCHIVE_RETENTION_DAYS);
    await archives.purge();
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("forgets no project while a copy that may hold its id cannot be read", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId, copy: kCastleId });
    const { projects, forgotten } = harness;
    const { archives } = projects;
    const copy = harness.projectFile("copy");
    const readable = await fs.readFile(copy, "utf8");
    await fs.writeFile(copy, "{");
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await archives.purge();
    assert.deepEqual(forgotten, []);

    await fs.writeFile(copy, readable);
    await archives.purge();
    assert.deepEqual(forgotten, []);

    await projects.remove("copy");
    pass(ARCHIVE_RETENTION_DAYS);
    await archives.purge();
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("forgets no project while an unreadable copy of it is archived", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId, copy: kCastleId });
    const { projects, forgotten } = harness;
    await fs.writeFile(harness.projectFile("copy"), "{");
    await projects.archive("copy");
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await projects.archives.purge();

    assert.deepEqual(forgotten, []);
    assert.deepEqual((await projects.archives.list()).map(({ slug }) => slug), ["copy"]);
  });

  test("tries again at the next purge when a project could not be forgotten", async() => {
    let locked = true;
    await using harness = await ProjectsHarness.open({ castle: kCastleId }, {
      forget: async() => {
        if (locked) {
          throw new Error("database is locked");
        }
      }
    });
    const { projects, forgotten } = harness;
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await projects.archives.purge();
    assert.deepEqual(await projects.archives.list(), []);
    assert.deepEqual(forgotten, []);

    locked = false;
    await projects.archives.purge();
    await projects.archives.purge();
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("purges in the background, logging what keeps it from reading the archives", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    await harness.projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    harness.projects.startPurge();
    await harness.projects.archives[Symbol.asyncDispose]();
    assert.deepEqual(harness.forgotten, [kCastleId]);

    const archives = harness.folder.join(STATE_DIRECTORY, "archives");
    await fs.rm(archives, { recursive: true });
    await fs.writeFile(archives, "");
    harness.projects.startPurge();
    await harness.projects.archives[Symbol.asyncDispose]();
    assert.deepEqual(harness.log.errors(), ["archives not purged"]);
  });

  test("purges past an archive it cannot read, logging which", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    const { projects, folder, log } = harness;
    await folder.write(`${STATE_DIRECTORY}/archives/stray/archive.json`, "{");
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await projects.archives.purge();

    assert.deepEqual(await projects.archives.list(), []);
    assert.partialDeepStrictEqual(log.logs[0], {
      level: "error",
      message: "archive not read",
      fields: { archive: "stray" }
    });
  });

  test("exports an archived project without starting it, saying why one has no download", async() => {
    await using harness = await ProjectsHarness.open({ castle: kCastleId });
    const { projects } = harness;
    const { archives } = projects;
    await projects.archive("castle");
    const [castle] = await archives.list();

    const { fileName, body } = await archives.export(castle.id);

    assert.equal(fileName, "castle.zip");
    assert.ok(body instanceof Uint8Array);
    assert.deepEqual(readAssetArchive(body).unwrap().assets, []);

    await harness.folder.writeProject("broken", {
      id: kBrokenId,
      editors: ["@jolly-pixel/editor.missing"]
    });
    await projects.archive("broken");
    const broken = (await archives.list()).find(({ slug }) => slug === "broken") ?? assert.fail();

    await assert.rejects(archives.export(broken.id), {
      name: "ProjectUnavailableError",
      message: /@jolly-pixel\/editor\.missing/
    });
    await archives.restore(broken.id, "broken");
    assert.deepEqual((await projects.statuses()).map(({ slug, id }) => [slug, id]), [
      ["broken", kBrokenId]
    ]);
  });
});
