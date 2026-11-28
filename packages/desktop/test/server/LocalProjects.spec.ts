// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, type TestContext } from "node:test";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";
import {
  ProjectList,
  type ProjectHost
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { LocalProjects } from "../../src/server/LocalProjects.ts";
import { tempDir } from "../helpers/tempDir.ts";

interface Fixture {
  dir: string;
  projects: LocalProjects;
  unavailable: Map<string, string>;
}

async function writeProjectFile(
  root: string
): Promise<void> {
  const file = path.join(root, PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ version: 1 }));
}

async function fixture(
  t: TestContext
): Promise<Fixture> {
  const dir = await tempDir(t, "desktop-projects-");
  const list = new ProjectList({
    file: path.join(dir, "state", "projects.json"),
    folder: path.join(dir, "created")
  });
  const unavailable = new Map<string, string>();
  const host: ProjectHost = {
    statuses: async() => (await list.list()).map((entry) => {
      return {
        ...entry,
        id: null,
        unavailable: unavailable.get(entry.slug) ?? null
      };
    }),
    remove: (slug) => list.remove(slug)
  };

  return {
    dir,
    projects: new LocalProjects({
      list,
      host,
      openProject: writeProjectFile
    }),
    unavailable
  };
}

describe("LocalProjects", () => {
  it("creates a project in the chosen folder and answers its slug", async(t) => {
    const { dir, projects } = await fixture(t);
    const root = path.join(dir, "games", "Castle");

    assert.equal(await projects.answer({ name: "create", root }), "Castle");

    assert.deepEqual(await projects.answer({ name: "list" }), [{
      slug: "Castle",
      root,
      unavailable: null
    }]);
    assert.ok((await fs.stat(path.join(root, PROJECT_FILE_PATH))).isFile());
  });

  it("lists why a project cannot open", async(t) => {
    const { dir, projects, unavailable } = await fixture(t);
    const root = path.join(dir, "terrain");
    await writeProjectFile(root);
    unavailable.set("terrain", "the shell lacks the terrain editor");

    await projects.answer({ name: "add", root });

    assert.deepEqual(await projects.answer({ name: "list" }), [{
      slug: "terrain",
      root,
      unavailable: "the shell lacks the terrain editor"
    }]);
  });
});
