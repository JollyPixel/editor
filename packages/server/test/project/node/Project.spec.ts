// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  DEFAULT_PROJECT_FILE,
  Project
} from "#src/project/node/Project.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";
import {
  FIRST_PARTY_PACKAGES,
  TEST_PROJECT_FILE
} from "../../helpers/testProject.ts";

// CONSTANTS
const kKindModule = `import * as z from ${JSON.stringify(import.meta.resolve("zod/mini"))};
export const ASSET_KINDS = {
  descriptors: [],
  optionsSchema: z.record(z.string(), z.unknown()),
  handlers: () => [{ kind: "local-kind" }]
};
`;

function editorPackage(
  name: string
): object {
  return {
    jollypixel: {
      editor: {
        name,
        kinds: [name]
      }
    }
  };
}

describe("Project", () => {
  test("resolves packages from the project before its folders and reserves the local ones", async() => {
    await using folder = await TempFolder.create();
    await folder.write("castle/node_modules/editor-a/package.json", editorPackage("editor-a"));
    await folder.write("castle/editors/local/package.json", editorPackage("local"));
    await folder.write("castle/kinds/local/package.json", { type: "module", main: "./index.js" });
    await folder.write("castle/kinds/local/index.js", kKindModule);
    const root = await folder.writeProject("castle", {
      editors: ["editor-a", "./editors/local"],
      kinds: {
        "./kinds/local": {},
        "@jolly-pixel/asset.voxel-model": {}
      }
    });

    const project = await Project.open(root, { packages: FIRST_PARTY_PACKAGES });

    assert.deepEqual(Array.from(project.editors, ({ dist, page }) => [dist, page.kind]), [
      [folder.join("castle", "node_modules", "editor-a", "dist"), "prebuilt"],
      [folder.join("castle", "editors", "local", "dist"), "built"]
    ]);
    assert.deepEqual(
      project.kinds.handlers().map((handler) => handler.kind),
      ["local-kind", "voxelmodel", "texture"]
    );
    assert.deepEqual(
      project.assetIgnores(),
      ["package.json", "editors/local/**", "kinds/local/**"]
    );
  });

  test("writes and opens the template when the project file is missing", async() => {
    await using folder = await TempFolder.create();
    const project = await Project.open(folder.path, {
      packages: FIRST_PARTY_PACKAGES,
      template: TEST_PROJECT_FILE
    });

    assert.deepEqual(JSON.parse(await fs.readFile(folder.join(PROJECT_FILE_PATH), "utf8")), {
      ...TEST_PROJECT_FILE,
      id: project.id
    });
    assert.deepEqual(
      project.editors.descriptors().map((editor) => editor.name),
      ["voxel-map", "voxel-model"]
    );
    assert.deepEqual(
      project.kinds.descriptors().map((descriptor) => descriptor.kind),
      ["blockset", "voxelmap", "voxelmodel", "texture"]
    );
  });

  test("opens the default project in memory without touching the root", async() => {
    await using folder = await TempFolder.create();
    const project = await Project.open(folder.path, { inMemory: true });

    assert.deepEqual(project.file.data, {
      ...DEFAULT_PROJECT_FILE,
      id: project.id
    });
    assert.deepEqual(await fs.readdir(folder.path), []);
  });

  test("adds only an id to an existing project file, once", async() => {
    await using folder = await TempFolder.create();
    const root = await folder.writeProject("castle");

    const project = await Project.open(root);

    assert.equal((await Project.open(root)).id, project.id);
    assert.deepEqual(JSON.parse(await fs.readFile(project.file.path, "utf8")), {
      version: 1,
      id: project.id
    });
  });

  test("names the package or project file that keeps it from opening", async() => {
    await using folder = await TempFolder.create();

    for (const [data, message] of [
      [
        { editors: ["@jolly-pixel/missing-editor"] },
        /^Cannot locate the package "@jolly-pixel\/missing-editor"\.$/
      ],
      [
        { kinds: { "@jolly-pixel/missing-kind": {} } },
        /^Cannot load the kind package "@jolly-pixel\/missing-kind"\.$/
      ],
      [
        { kinds: { "@jolly-pixel/asset.pixel-art": { defaultSize: 64 } } },
        /^"@jolly-pixel\/asset\.pixel-art" received invalid options:/
      ],
      [{ editors: [""] }, /^".*castle.*" is invalid:/]
    ] as const) {
      const root = await folder.writeProject("castle", data);

      await assert.rejects(Project.open(root, { packages: FIRST_PARTY_PACKAGES }), {
        name: "TypeError",
        message
      });
    }
  });

  test("reads the kind filter, dropping kinds the project no longer has", async() => {
    await using folder = await TempFolder.create();
    const root = await folder.writeProject("castle", {
      kinds: {
        "@jolly-pixel/asset.voxel-model": {}
      },
      kindFilter: {
        hidden: ["voxelanimation", "voxelmodel"]
      }
    });

    const { kindFilter } = await Project.open(root, { packages: FIRST_PARTY_PACKAGES });

    assert.deepEqual(kindFilter.hidden, ["voxelmodel"]);
  });

  test("leaves the project file alone when an added package does not load", async() => {
    await using folder = await TempFolder.create();
    const project = await Project.open(folder.path);
    const before = await fs.readFile(project.file.path, "utf8");

    await assert.rejects(project.addPackages({
      editors: ["editor-b"],
      kinds: []
    }), /Cannot locate the package "editor-b"/);

    assert.equal(await fs.readFile(project.file.path, "utf8"), before);
    assert.deepEqual(project.packages.editors, []);
  });
});
