// Import Node.js Dependencies
import {
  after,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { ProjectList } from "#src/projects/node/ProjectList.ts";
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { UnknownProjectError } from "#src/projects/node/errors/UnknownProjectError.ts";
import {
  createTempDir,
  removeTempDir
} from "../../helpers/tempDir.ts";

// CONSTANTS
const kRoots: string[] = [];

interface Fixture {
  dir: string;
  file: string;
  open(): ProjectList;
  project(...names: string[]): Promise<string>;
}

async function fixture(): Promise<Fixture> {
  const dir = await createTempDir("project-list-");
  kRoots.push(dir);
  const file = path.join(dir, "state", "projects.json");

  return {
    dir,
    file,
    open: () => new ProjectList({
      file,
      folder: path.join(dir, "created")
    }),
    project: async(...names) => {
      const root = path.join(dir, ...names);
      const projectFile = path.join(root, PROJECT_FILE_PATH);
      await fs.mkdir(path.dirname(projectFile), { recursive: true });
      await fs.writeFile(projectFile, JSON.stringify({ version: 1 }));

      return root;
    }
  };
}

async function slugs(
  projects: ProjectList
): Promise<string[]> {
  return (await projects.list()).map((entry) => entry.slug);
}

describe("ProjectList", () => {
  after(async() => {
    await Promise.all(kRoots.map((root) => removeTempDir(root)));
  });

  test("names an added folder after itself, fitting the slug and avoiding taken names", async() => {
    const { project, open } = await fixture();
    const projects = open();

    const castle = await project("castle");
    assert.deepEqual(await projects.add(castle), {
      slug: "castle",
      root: castle
    });
    await projects.add(await project("other", "Castle"));
    await projects.add(await project("_My Game!"));
    await projects.add(await project("!!!"));

    assert.deepEqual(
      await slugs(projects),
      ["castle", "Castle-2", "My-Game", "project"]
    );
    assert.deepEqual(await projects.add(castle), {
      slug: "castle",
      root: castle
    });
    assert.equal((await projects.list()).length, 4);
  });

  test("lists every folder added at once again from its file", async() => {
    const { project, open } = await fixture();
    const roots = await Promise.all([
      project("castle"),
      project("forest"),
      project("moon")
    ]);

    const projects = open();
    await Promise.all(roots.map((root) => projects.add(root)));

    assert.deepEqual(await open().list(), [
      {
        slug: "castle",
        root: roots[0]
      },
      {
        slug: "forest",
        root: roots[1]
      },
      {
        slug: "moon",
        root: roots[2]
      }
    ]);
  });

  test("refuses to add a folder holding no project", async() => {
    const { dir, open } = await fixture();
    const notes = path.join(dir, "notes");
    await fs.mkdir(notes);
    const projects = open();

    await assert.rejects(projects.add(notes), ProjectFolderError);
    assert.deepEqual(await projects.list(), []);
  });

  test("sees and keeps the projects another list added to the same file", async() => {
    const { project, open } = await fixture();
    const first = open();
    const second = open();
    assert.deepEqual(await first.list(), []);

    await second.add(await project("castle"));
    assert.deepEqual(await slugs(first), ["castle"]);

    await first.add(await project("forest"));
    assert.deepEqual(await slugs(second), ["castle", "forest"]);
  });

  test("creates a project folder in its folder, refusing a taken name", async() => {
    const { dir, open } = await fixture();
    const projects = open();

    const castle = await projects.create("castle");

    assert.equal(castle, path.join(dir, "created", "castle"));
    assert.ok((await fs.stat(castle)).isDirectory());
    await assert.rejects(projects.create("CASTLE"), ProjectFolderError);
    await fs.mkdir(path.join(dir, "created", "moon"));
    await assert.rejects(projects.create("moon"), ProjectFolderError);
    await assert.rejects(projects.create("../moon"), ProjectFolderError);
  });

  test("renames a project without moving its folder", async() => {
    const { project, open } = await fixture();
    const projects = open();
    const castle = await project("castle");
    await projects.add(castle);
    await projects.add(await project("forest"));

    assert.equal(await projects.rename("castle", "fortress"), castle);

    assert.deepEqual(await slugs(open()), ["forest", "fortress"]);
    assert.equal(await projects.resolve("fortress"), castle);
    assert.equal(await projects.resolve("castle"), null);
    await assert.rejects(projects.rename("forest", "Fortress"), ProjectFolderError);
    await assert.rejects(projects.rename("forest", "../moon"), ProjectFolderError);
    await assert.rejects(projects.rename("castle", "moon"), UnknownProjectError);
  });

  test("forgets a removed project, leaving its folder untouched", async() => {
    const { project, open } = await fixture();
    const projects = open();
    const castle = await project("castle");
    await projects.add(castle);

    await projects.remove("castle");

    assert.deepEqual(await open().list(), []);
    assert.ok((await fs.stat(path.join(castle, PROJECT_FILE_PATH))).isFile());
    await assert.rejects(projects.remove("castle"), UnknownProjectError);
  });

  test("hides a folder that lost its project until it comes back", async() => {
    const { dir, project, open } = await fixture();
    const projects = open();
    const castle = await project("castle");
    await projects.add(castle);
    const moved = path.join(dir, "moved");

    await fs.rename(castle, moved);

    assert.deepEqual(await projects.list(), []);
    assert.equal(await projects.resolve("castle"), null);

    await fs.rename(moved, castle);

    assert.equal(await open().resolve("castle"), castle);
  });

  test("refuses a corrupt list file instead of replacing it", async() => {
    const { file, project, open } = await fixture();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, "{ not json");
    const projects = open();

    await assert.rejects(projects.list(), ProjectFolderError);
    await assert.rejects(projects.add(await project("castle")), ProjectFolderError);
    assert.equal(await fs.readFile(file, "utf8"), "{ not json");
  });
});
