// Import Node.js Dependencies
import {
  after,
  beforeEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import {
  PROJECT_FILE_PATH,
  readAssetArchive
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { Project } from "#src/project/node/Project.ts";
import { ARCHIVE_RETENTION_DAYS } from "#src/projects/api.ts";
import type { HostedArchives } from "#src/projects/node/HostedArchives.ts";
import { HostedProjects } from "#src/projects/node/HostedProjects.ts";
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import { ProjectUnavailableError } from "#src/projects/node/errors/ProjectUnavailableError.ts";
import { ProjectFolders } from "../../helpers/projectFolders.ts";

// CONSTANTS
const kStart = Date.parse("2026-12-17T00:00:00.000Z");
const kDayMs = 24 * 60 * 60_000;
const kCastleId = randomUUID();

interface ArchivesHarness {
  folder: string;
  projects: HostedProjects<never>;
  archives: HostedArchives;
  forgotten: string[];
}

describe("HostedArchives", () => {
  const folders = new ProjectFolders();

  beforeEach(() => {
    mock.timers.reset();
    mock.timers.enable({
      apis: ["Date"],
      now: kStart
    });
  });

  after(async() => {
    mock.timers.reset();
    await folders.remove();
  });

  async function host(
    ids: Record<string, string>,
    forget?: (projectId: string) => void
  ): Promise<ArchivesHarness> {
    const folder = await folders.create(ids);
    const forgotten: string[] = [];
    const projects = new HostedProjects<never>({
      registry: new ProjectFolder(folder),
      openProject: (root) => Project.open(root),
      start: () => Promise.reject(new Error("an archive starts no project")),
      forget: (projectId) => {
        forget?.(projectId);
        forgotten.push(projectId);
      }
    });

    return {
      folder,
      projects,
      archives: projects.archives,
      forgotten
    };
  }

  function pass(
    days: number
  ): void {
    mock.timers.setTime(Date.now() + days * kDayMs);
  }

  test("removes a deleted project for good once its retention ends", async() => {
    const { projects, archives, forgotten } = await host({ castle: kCastleId });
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
    const { projects, archives } = await host({ castle: kCastleId });
    await projects.archive("castle");
    pass(365);
    await archives.purge();
    const [archive] = await archives.list();
    assert.equal(archive.expiresAt, null);

    await archives.expire(archive.id);
    const [{ expiresAt }] = await archives.list();
    pass(5);
    await archives.expire(archive.id);

    assert.equal(
      expiresAt,
      new Date(kStart + (365 + ARCHIVE_RETENTION_DAYS) * kDayMs).toISOString()
    );
    assert.equal((await archives.list())[0].expiresAt, expiresAt);
  });

  test("remembers the members of a removed project while a copy holds its id", async() => {
    const { projects, archives, forgotten } = await host({
      castle: kCastleId,
      copy: kCastleId
    });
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

  test("forgets no project while a copy that may hold its id cannot be read", async(t) => {
    const logged = t.mock.method(console, "error", () => undefined);
    const { folder, projects, archives, forgotten } = await host({
      castle: kCastleId,
      copy: kCastleId
    });
    const copy = path.join(folder, "copy", PROJECT_FILE_PATH);
    const readable = await fs.readFile(copy, "utf8");
    await fs.writeFile(copy, "{");
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await archives.purge();
    assert.deepEqual(forgotten, []);
    assert.equal(logged.mock.callCount(), 1);

    await fs.writeFile(copy, readable);
    await archives.purge();
    assert.deepEqual(forgotten, []);

    await projects.remove("copy");
    pass(ARCHIVE_RETENTION_DAYS);
    await archives.purge();
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("forgets no project while an unreadable copy of it is archived", async(t) => {
    t.mock.method(console, "error", () => undefined);
    const { folder, projects, archives, forgotten } = await host({
      castle: kCastleId,
      copy: kCastleId
    });
    await fs.writeFile(path.join(folder, "copy", PROJECT_FILE_PATH), "{");
    await projects.archive("copy");
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await archives.purge();

    assert.deepEqual(forgotten, []);
    assert.deepEqual((await archives.list()).map(({ slug }) => slug), ["copy"]);
  });

  test("tries again at the next purge when a project could not be forgotten", async(t) => {
    t.mock.method(console, "error", () => undefined);
    let locked = true;
    const { projects, archives, forgotten } = await host({ castle: kCastleId }, () => {
      if (locked) {
        throw new Error("database is locked");
      }
    });
    await projects.remove("castle");
    pass(ARCHIVE_RETENTION_DAYS);

    await archives.purge();
    assert.deepEqual(await archives.list(), []);
    assert.deepEqual(forgotten, []);

    locked = false;
    await archives.purge();
    await archives.purge();
    assert.deepEqual(forgotten, [kCastleId]);
  });

  test("exports an archived project without starting it", async() => {
    const { projects, archives } = await host({ castle: kCastleId });
    await projects.archive("castle");
    const [archive] = await archives.list();

    const { fileName, body } = await archives.export(archive.id);

    assert.equal(fileName, "castle.zip");
    assert.ok(body instanceof Uint8Array);
    assert.deepEqual(readAssetArchive(body).unwrap().assets, []);
  });

  test("archives and restores a project that cannot open, saying why it has no download", async() => {
    const { folder, projects, archives } = await host({ castle: kCastleId });
    await fs.writeFile(
      path.join(folder, "castle", PROJECT_FILE_PATH),
      JSON.stringify({
        version: 1,
        id: kCastleId,
        editors: ["@jolly-pixel/editor.missing"]
      })
    );
    await projects.archive("castle");
    const [archive] = await archives.list();

    await assert.rejects(
      archives.export(archive.id),
      (error) => error instanceof ProjectUnavailableError &&
        error.message.includes("@jolly-pixel/editor.missing")
    );
    await archives.restore(archive.id, "castle");

    assert.deepEqual(
      (await projects.statuses()).map((status) => [status.slug, status.id]),
      [["castle", kCastleId]]
    );
  });
});
