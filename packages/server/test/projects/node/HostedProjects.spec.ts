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
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { Project } from "#src/project/node/Project.ts";
import { DEFAULT_ACCESS } from "#src/project/node/ProjectAccess.ts";
import { HostedProjects } from "#src/projects/node/HostedProjects.ts";
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import { ProjectList } from "#src/projects/node/ProjectList.ts";
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import {
  createTempDir,
  removeTempDir
} from "../../helpers/tempDir.ts";

// CONSTANTS
const kRoots: string[] = [];

describe("HostedProjects", () => {
  after(async() => {
    await Promise.all(kRoots.map((root) => removeTempDir(root)));
  });

  test("lists a project without an id as available, leaving its file untouched", async() => {
    const folder = await createTempDir("hosted-projects-");
    kRoots.push(folder);
    const file = path.join(folder, "castle", PROJECT_FILE_PATH);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify({ version: 1 }));
    await using projects = new HostedProjects({
      registry: new ProjectFolder(folder),
      openProject: (root) => Project.open(root),
      start: () => Promise.reject(new Error("listing starts no project")),
      forget: () => undefined
    });

    const statuses = await projects.statuses();

    assert.deepEqual(statuses, [{
      slug: "castle",
      root: path.join(folder, "castle"),
      id: null,
      access: {
        join: DEFAULT_ACCESS.join,
        listed: DEFAULT_ACCESS.listed,
        description: DEFAULT_ACCESS.description
      },
      unavailable: null
    }]);
    assert.deepEqual(JSON.parse(await fs.readFile(file, "utf8")), {
      version: 1
    });
  });

  test("opens an unchanged project once across listings", async() => {
    const { projects, opened } = await idProjectHost();

    await projects.statuses();
    const statuses = await projects.statuses();

    assert.equal(opened.length, 1);
    assert.equal(statuses[0].unavailable, null);
  });

  test("checks a project again once its file changes", async() => {
    const { projects, opened, file } = await idProjectHost();
    await projects.statuses();

    const data = JSON.parse(await fs.readFile(file, "utf8"));
    await fs.writeFile(file, JSON.stringify({ ...data, description: "Castle" }));
    await projects.statuses();

    assert.equal(opened.length, 2);
  });

  test("checks a renamed project again under its new name", async() => {
    const { projects, opened } = await idProjectHost();
    await projects.statuses();

    await projects.rename("castle", "keep");
    const statuses = await projects.statuses();

    assert.equal(opened.length, 2);
    assert.deepEqual(statuses.map(({ slug }) => slug), ["keep"]);
  });

  test("checks a project that fails to open on every listing", async() => {
    const { projects, opened } = await idProjectHost(
      () => Promise.reject(new Error("missing editor"))
    );

    await projects.statuses();
    const statuses = await projects.statuses();

    assert.equal(opened.length, 2);
    assert.equal(statuses[0].unavailable, "missing editor");
  });

  test("unlists the projects of a list, which keeps no archived ones", async() => {
    const state = await createTempDir("hosted-projects-");
    kRoots.push(state);
    const registry = new ProjectList({
      file: path.join(state, "projects.json"),
      folder: path.join(state, "projects")
    });
    await using projects = new HostedProjects<never>({
      registry,
      openProject: (root) => Project.open(root),
      start: () => Promise.reject(new Error("unlisting starts no project")),
      forget: () => undefined
    });
    await projects.create("castle");
    const [{ root }] = await projects.statuses();

    assert.equal(projects.removal, "unlist");
    await assert.rejects(projects.archive("castle"), ProjectFolderError);
    assert.equal((await projects.statuses()).length, 1);

    await projects.remove("castle");

    assert.deepEqual(await projects.statuses(), []);
    await fs.access(path.join(root, PROJECT_FILE_PATH));
  });
});

interface IdProjectHost {
  projects: HostedProjects<never>;
  opened: string[];
  file: string;
}

async function idProjectHost(
  open: (root: string) => Promise<Project> = (root) => Project.open(root)
): Promise<IdProjectHost> {
  const folder = await createTempDir("hosted-projects-");
  kRoots.push(folder);
  const file = path.join(folder, "castle", PROJECT_FILE_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify({ version: 1, id: randomUUID() }));
  const opened: string[] = [];

  return {
    projects: new HostedProjects({
      registry: new ProjectFolder(folder),
      openProject: (root) => {
        opened.push(root);

        return open(root);
      },
      start: () => Promise.reject(new Error("listing starts no project")),
      forget: () => undefined
    }),
    opened,
    file
  };
}
