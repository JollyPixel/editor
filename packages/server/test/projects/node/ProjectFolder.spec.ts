// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { UnknownProjectError } from "#src/projects/node/errors/UnknownProjectError.ts";
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

async function slugs(
  projects: ProjectFolder
): Promise<string[]> {
  return (await projects.list()).map(({ slug }) => slug);
}

describe("ProjectFolder", () => {
  test("resolves the project folders it holds, even added later, and nothing else", async() => {
    await using folder = await TempFolder.create();
    const castle = await folder.writeProject("castle");
    await fs.mkdir(folder.join("notes"));
    const projects = new ProjectFolder(folder.path);

    for (const slug of ["forest", "notes", "..", "castle/..", "CASTLE"]) {
      assert.equal(await projects.resolve(slug), null, slug);
    }
    assert.equal(await projects.resolve("castle"), castle);
    assert.deepEqual(await slugs(projects), ["castle"]);

    const forest = await folder.writeProject("forest");
    assert.equal(await projects.resolve("forest"), forest);
    assert.deepEqual(await slugs(projects), ["castle", "forest"]);
  });

  test("renames and creates project folders, but never under a taken or unusable name", async() => {
    await using folder = await TempFolder.create();
    await folder.writeProject("castle");
    await folder.writeProject("forest");
    const projects = new ProjectFolder(folder.path);

    assert.equal(await projects.rename("castle", "fortress"), folder.join("fortress"));

    for (const slug of ["fortress", "../moon"]) {
      await assert.rejects(projects.rename("forest", slug), ProjectFolderError, slug);
      await assert.rejects(
        projects.create(slug, () => assert.fail("nothing is created")),
        ProjectFolderError,
        slug
      );
    }
    await assert.rejects(projects.rename("castle", "moon"), UnknownProjectError);
    assert.deepEqual(await slugs(projects), ["forest", "fortress"]);
  });

  test("removes a project into its archives with an end date, or discards it", async() => {
    await using folder = await TempFolder.create();
    await folder.writeProject("castle");
    await folder.writeProject("forest");
    const projects = new ProjectFolder(folder.path);

    await projects.remove("castle");
    await projects.discard("forest");

    assert.deepEqual(await slugs(projects), []);
    await assert.rejects(fs.access(folder.join("forest")));
    const archives = await projects.archives.list();
    assert.deepEqual(archives.map(({ slug }) => slug), ["castle"]);
    assert.notEqual(archives[0].expiresAt, null);
    await assert.rejects(projects.remove("castle"), UnknownProjectError);
    await assert.rejects(projects.discard("forest"), UnknownProjectError);
  });
});
