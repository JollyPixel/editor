// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ProjectFile } from "@jolly-pixel/asset-server/node";

// Import Internal Dependencies
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import { ProjectIds } from "#src/projects/node/ProjectIds.ts";
import { ProjectList } from "#src/projects/node/ProjectList.ts";
import { ProjectRecords } from "#src/projects/node/ProjectRecords.ts";
import type { ProjectRegistry } from "#src/projects/node/ProjectRegistry.ts";
import { SingleProject } from "#src/projects/node/SingleProject.ts";
import type { ProjectRecord } from "#src/storage/node/ProjectStorage.ts";
import { S3Storage } from "../../helpers/S3Storage.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

function openRecords(
  storage: S3Storage,
  registry: ProjectRegistry
): ProjectRecords {
  return new ProjectRecords({
    storage: storage.projects,
    registry,
    ids: new ProjectIds(registry)
  });
}

function record(
  slug: string,
  id: string = randomUUID()
): ProjectRecord {
  return {
    version: 1,
    id,
    slug,
    archived: false,
    file: {
      version: 1,
      id
    }
  };
}

function file(
  id?: string
): ProjectFile {
  return new ProjectFile("unused", {
    version: 1,
    ...id !== undefined && { id }
  });
}

async function slugs(
  registry: ProjectRegistry
): Promise<string[]> {
  return (await registry.list()).map(({ slug }) => slug);
}

describe("ProjectRecords.refresh", () => {
  test("records the folder holding the project, and archives it once none does", async() => {
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    const records = openRecords(storage, new ProjectFolder(folder.path));
    const id = randomUUID();
    await folder.writeProject("castle", { id });

    await records.refresh({ slug: "unnamed", file: file() });
    assert.deepEqual(await storage.recorded(), []);

    await records.refresh({ slug: "copy", file: file(id) });
    assert.deepEqual(await storage.recorded(), [["castle", false]]);

    await fs.rm(folder.join("castle"), { recursive: true });
    await records.refresh({ slug: "castle", file: file(id) });
    assert.deepEqual(await storage.recorded(), [["castle", true]]);

    void records.refresh({ slug: "castle", file: file(id) });
    await records.remove(id);
    assert.equal(storage.service.objects.size, 0);
  });

  test("reports a record that cannot be saved, without failing", async(t) => {
    const errors = t.mock.method(console, "error", () => undefined);
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    storage.service.refuses = /^/;

    await openRecords(storage, new ProjectFolder(folder.path))
      .refresh({ slug: "castle", file: file(randomUUID()) });

    assert.equal(errors.mock.callCount(), 1);
  });
});

describe("ProjectRecords.recover", () => {
  test("recovers two projects of one name, the second under its id", async(t) => {
    t.mock.method(console, "info", () => undefined);
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    const ids = [randomUUID(), randomUUID()].sort();
    for (const id of ids) {
      await storage.projects.saveRecord(record("castle", id));
    }
    await fs.mkdir(folder.join("projects"));

    for (const registry of [
      new ProjectFolder(folder.join("projects")),
      new ProjectList({
        file: folder.join("projects.json"),
        folder: folder.join("listed")
      })
    ]) {
      await openRecords(storage, registry).recover();

      assert.deepEqual((await slugs(registry)).sort(), [ids[1], "castle"].sort());
    }
  });

  test("brings back at the next start what an interrupted recovery left", async(t) => {
    t.mock.method(console, "info", () => undefined);
    const errors = t.mock.method(console, "error", () => undefined);
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    for (const slug of ["castle", "forest", "keep"]) {
      await storage.projects.saveRecord(record(slug));
    }
    const registry = new ProjectFolder(folder.path);
    const recover = registry.recover.bind(registry);
    let recovered = 0;
    t.mock.method(registry, "recover", (...[project, fill]: Parameters<typeof recover>) => {
      recovered++;

      return recover(project, recovered === 1 ?
        fill :
        () => Promise.reject(new Error("no space left")));
    });
    await openRecords(storage, registry).recover();
    assert.equal((await slugs(registry)).length, 1);
    assert.equal(errors.mock.callCount(), 2);
    t.mock.restoreAll();
    t.mock.method(console, "info", () => undefined);

    await openRecords(storage, registry).recover();

    assert.deepEqual(await slugs(registry), ["castle", "forest", "keep"]);
  });

  test("leaves alone the projects it holds, archived or unreadable ones included", async(t) => {
    t.mock.method(console, "info", () => undefined);
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    const registry = new ProjectFolder(folder.path);
    const records = [record("castle"), record("forest"), record("keep")];
    for (const { slug, id } of records) {
      await folder.writeProject(slug, { id });
      await storage.projects.saveRecord(record(slug, id));
    }
    await registry.rename("castle", "tower");
    await registry.remove("forest");
    await folder.write("keep/.jollypixel/project.json", "{");

    await openRecords(storage, registry).recover();

    assert.deepEqual(await slugs(registry), ["keep", "tower"]);
  });

  test("recovers a single project only from the record of its folder name", async(t) => {
    t.mock.method(console, "info", () => undefined);
    await using storage = await S3Storage.open();
    await using folder = await TempFolder.create();
    const id = randomUUID();
    await storage.projects.saveRecord(record("castle", id));

    for (const slug of ["castle", "forest"]) {
      await openRecords(storage, new SingleProject(folder.join(slug))).recover();
    }

    assert.equal((await ProjectFile.read(folder.join("castle"))).data.id, id);
    await assert.rejects(fs.stat(folder.join("forest")), { code: "ENOENT" });
  });
});
