// Import Node.js Dependencies
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { UnknownProjectError } from "#src/projects/node/errors/UnknownProjectError.ts";
import { ProjectList } from "#src/projects/node/ProjectList.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kListFile = "state/projects.json";

function openList(
  folder: TempFolder
): ProjectList {
  return new ProjectList({
    file: folder.join(kListFile),
    folder: folder.join("created")
  });
}

async function writeProjectFile(
  root: string
): Promise<void> {
  const file = path.join(root, PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ version: 1 }));
}

async function slugs(
  projects: ProjectList
): Promise<string[]> {
  return (await projects.list()).map(({ slug }) => slug);
}

describe("ProjectList", () => {
  test("names an added folder after itself, fitting the slug and avoiding taken names", async() => {
    await using folder = await TempFolder.create();
    const projects = openList(folder);
    await fs.mkdir(folder.join("notes"));

    for (const [name, slug] of [
      ["castle", "castle"],
      ["other/Castle", "Castle-2"],
      ["_My Game!", "My-Game"],
      ["!!!", "project"],
      ["castle", "castle"]
    ]) {
      const root = await folder.writeProject(name);

      assert.deepEqual(await projects.add(root), { slug, root });
    }
    await assert.rejects(projects.add(folder.join("notes")), ProjectFolderError);
    assert.deepEqual(await slugs(projects), ["castle", "Castle-2", "My-Game", "project"]);
  });

  test("shares its file with other lists, losing no folder added at once", async() => {
    await using folder = await TempFolder.create();
    const [first, second] = [openList(folder), openList(folder)];
    assert.deepEqual(await first.list(), []);
    const expected = await Promise.all(["castle", "forest", "moon"].map(async(slug) => {
      return {
        slug,
        root: await folder.writeProject(slug)
      };
    }));

    await Promise.all(expected.map(({ root }) => second.add(root)));
    assert.deepEqual(await first.list(), expected);

    await first.add(await folder.writeProject("sun"));
    assert.deepEqual(await slugs(second), ["castle", "forest", "moon", "sun"]);
  });

  test("creates a project in its folder or a chosen empty one, announced once it is there", async() => {
    await using folder = await TempFolder.create();
    const projects = openList(folder);
    const forest = folder.join("games", "Forest");
    const roots = [folder.join("created", "castle"), forest];
    const held: number[] = [];
    projects.on("changed", () => {
      held.push(roots.filter((root) => existsSync(path.join(root, PROJECT_FILE_PATH))).length);
    });
    await fs.mkdir(folder.join("empty"));
    await fs.mkdir(folder.join("created", "moon"), { recursive: true });
    await folder.write("notes/todo.txt", "draw a castle");

    assert.equal(await projects.create("castle", writeProjectFile), roots[0]);
    assert.deepEqual(await projects.createAt(forest, writeProjectFile), {
      slug: "Forest",
      root: forest
    });
    await projects.createAt(folder.join("empty"), writeProjectFile);

    for (const slug of ["forest", "moon", "../moon"]) {
      await assert.rejects(projects.create(slug, writeProjectFile), ProjectFolderError, slug);
    }
    await assert.rejects(
      projects.createAt(folder.join("notes"), writeProjectFile),
      ProjectFolderError
    );
    await assert.rejects(
      projects.create("sun", () => Promise.reject(new Error("no template"))),
      { message: "no template" }
    );
    assert.deepEqual(held, [1, 2, 2]);
    assert.deepEqual(await slugs(openList(folder)), ["castle", "empty", "Forest"]);
    assert.deepEqual(await fs.readdir(folder.join("notes")), ["todo.txt"]);
  });

  test("renames and removes a project without touching its folder, announcing each", async() => {
    await using folder = await TempFolder.create();
    const projects = openList(folder);
    const castle = await folder.writeProject("castle");
    let changes = 0;
    projects.on("changed", () => changes++);
    await projects.add(castle);
    await projects.add(await folder.writeProject("forest"));

    assert.equal(await projects.rename("castle", "fortress"), castle);
    assert.equal(await projects.resolve("fortress"), castle);
    assert.equal(await projects.resolve("castle"), null);
    for (const slug of ["Fortress", "../moon"]) {
      await assert.rejects(projects.rename("forest", slug), ProjectFolderError, slug);
    }
    await assert.rejects(projects.rename("castle", "moon"), UnknownProjectError);
    assert.deepEqual(await slugs(openList(folder)), ["forest", "fortress"]);

    await projects.remove("fortress");
    await assert.rejects(projects.remove("fortress"), UnknownProjectError);
    assert.deepEqual(await slugs(openList(folder)), ["forest"]);
    await fs.access(path.join(castle, PROJECT_FILE_PATH));
    assert.equal(changes, 4);
  });

  test("hides a folder that lost its project until it comes back", async() => {
    await using folder = await TempFolder.create();
    const projects = openList(folder);
    const castle = await folder.writeProject("castle");
    await projects.add(castle);

    await fs.rename(castle, folder.join("moved"));
    assert.deepEqual(await projects.list(), []);
    assert.equal(await projects.resolve("castle"), null);

    await fs.rename(folder.join("moved"), castle);
    assert.equal(await openList(folder).resolve("castle"), castle);
  });

  test("discards a project by forgetting it, and reports a list it cannot read", async() => {
    await using folder = await TempFolder.create();
    const projects = openList(folder);
    const castle = await folder.writeProject("castle");
    await projects.add(castle);

    await projects.discard("castle");
    assert.deepEqual(await projects.list(), []);
    await fs.access(castle);

    await fs.rm(folder.join(kListFile));
    await fs.mkdir(folder.join(kListFile));
    await assert.rejects(projects.list(), { code: "EISDIR" });
  });

  test("refuses a corrupt list file instead of replacing it", async() => {
    await using folder = await TempFolder.create();
    const file = await folder.write(kListFile, "{ not json");
    const projects = openList(folder);

    await assert.rejects(projects.list(), ProjectFolderError);
    await assert.rejects(projects.add(await folder.writeProject("castle")), ProjectFolderError);
    assert.equal(await fs.readFile(file, "utf8"), "{ not json");
  });
});
