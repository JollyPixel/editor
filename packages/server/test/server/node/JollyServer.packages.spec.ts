// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import { ACCOUNTS_URL_PATH } from "@jolly-pixel/accounts";
import {
  PROJECT_FILE_PATH,
  readAssetArchive,
  type AssetSeedMap
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  AUDIT_URL_PATH,
  auditPageSchema
} from "#src/audit/api.ts";
import { NO_SHELL_PREFERENCES } from "#src/preferences/PreferenceScopes.ts";
import {
  PROJECT_URL_PATH,
  projectSettingsReplySchema,
  type ProjectSettingsReply
} from "#src/project/api.ts";
import { ManifestRoute } from "#src/project/node/ManifestRoute.ts";
import { DEFAULT_ACCESS } from "#src/project/node/ProjectAccess.ts";
import { Project } from "#src/project/node/Project.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";
import { ProjectHosting } from "#src/projects/node/ProjectHosting.ts";
import { JollyServer } from "#src/server/node/JollyServer.ts";
import { browser } from "#src/testing.ts";
import {
  FOLDER_PASSWORD,
  postJson,
  type ServerBrowser
} from "../../helpers/folderServer.ts";
import { createShell } from "../../helpers/jollyServer.ts";
import {
  createTempDir,
  removeTempDir
} from "../../helpers/tempDir.ts";
import {
  FIRST_PARTY_PACKAGES,
  TEST_PROJECT_FILE,
  openTestProject,
  testSeed
} from "../../helpers/testProject.ts";

// CONSTANTS
const kMapEditor = "@jolly-pixel/editor.voxel-map";
const kMapKinds = "@jolly-pixel/asset.voxel-map";
const kModelEditor = "@jolly-pixel/editor.voxel-model";
const kModelKinds = "@jolly-pixel/asset.voxel-model";
const kModelPath = "models/model.voxelmodel.json";
const kOldProject = {
  version: 1,
  editors: [kMapEditor],
  kinds: {
    [kMapKinds]: {
      voxelmap: {
        chunkSize: 8
      }
    }
  },
  access: {
    ...DEFAULT_ACCESS,
    join: "open",
    defaultRole: "member"
  }
};

interface CastleOptions {
  sections?: Readonly<Record<string, unknown>>;
  files?: Readonly<Record<string, string | Uint8Array>>;
}

interface OpenedCastle {
  server: JollyServer;
  url: URL;
  file: string;
  alice: ServerBrowser;
  projectUrl: URL;
  packagesUrl: URL;
}

describe("JollyServer project packages", () => {
  let root: string;
  let shell: string;
  let seed: AssetSeedMap;

  before(async() => {
    root = await createTempDir("studio-packages-");
    shell = await createShell(root);
    seed = await testSeed();
    await fs.writeFile(
      path.join(shell, PROJECT_MANIFEST_FILE),
      new ManifestRoute(await openTestProject()).source
    );
  });

  after(async() => {
    await removeTempDir(root);
  });

  async function openCastle(
    options: CastleOptions = {}
  ): Promise<OpenedCastle> {
    const projects = await fs.mkdtemp(path.join(root, "projects-"));
    const castle = path.join(projects, "castle");
    const files = {
      ...options.files,
      [PROJECT_FILE_PATH]: JSON.stringify({
        ...kOldProject,
        ...options.sections,
        id: randomUUID()
      })
    };
    for (const [name, content] of Object.entries(files)) {
      const target = path.join(castle, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content);
    }
    const server = await JollyServer.open({
      hosting: ProjectHosting.folder(projects),
      openProject: (projectRoot) => Project.open(projectRoot, {
        packages: FIRST_PARTY_PACKAGES,
        template: TEST_PROJECT_FILE
      }),
      shell,
      backend: {
        seed: {
          "maps/overworld.blockset.json": seed["maps/overworld.blockset.json"],
          "maps/overworld.voxelmap.json": seed["maps/overworld.voxelmap.json"]
        },
        preferences: NO_SHELL_PREFERENCES
      }
    });
    const url = await server.listen(0, "127.0.0.1");
    const alice = browser(new URL(`p/castle${ACCOUNTS_URL_PATH}`, url));
    await alice.client.register("Alice", FOLDER_PASSWORD);

    return {
      server,
      url,
      file: path.join(castle, PROJECT_FILE_PATH),
      alice,
      projectUrl: new URL(`p/castle${PROJECT_URL_PATH}`, url),
      packagesUrl: new URL(`p/castle${PROJECT_URL_PATH}packages`, url)
    };
  }

  test("adds an editor of the build with its kinds to a project created before it", async() => {
    const { server, url, file, alice, projectUrl, packagesUrl } = await openCastle();
    await using _server = server;
    const offered = await readSettings(alice, projectUrl);

    const added = await postJson(alice, packagesUrl, {
      revision: offered.revision,
      name: kModelEditor
    });

    assert.deepEqual(offered.available, [
      {
        name: kModelEditor,
        kinds: ["Voxel model"]
      }
    ]);
    assert.equal(added.status, 204);
    const settings = await readSettings(alice, projectUrl);
    assert.deepEqual(settings.available, []);
    assert.deepEqual(settings.editors, [kMapEditor, kModelEditor]);
    const manifest = ProjectManifest.parse(await (
      await alice.fetch(new URL(`p/castle/${PROJECT_MANIFEST_FILE}`, url))
    ).json());
    assert.deepEqual(
      manifest.editors.map((editor) => editor.name),
      ["voxel-map", "voxel-model"]
    );
    const saved = JSON.parse(await fs.readFile(file, "utf8"));
    assert.deepEqual(saved.kinds, {
      ...kOldProject.kinds,
      [kModelKinds]: {}
    });
    const audit = auditPageSchema.parse(await (
      await alice.fetch(new URL(`p/castle${AUDIT_URL_PATH}?category=settings`, url))
    ).json());
    assert.deepEqual(
      audit.rows.map((row) => (row.type === "settings" ?
        [row.actor.name, row.section, row.before, row.after] :
        row.type)),
      [[
        "Alice",
        "packages",
        {
          editors: [kMapEditor],
          kinds: [kMapKinds]
        },
        {
          editors: [kMapEditor, kModelEditor],
          kinds: [kMapKinds, kModelKinds]
        }
      ]]
    );
  });

  test("gives its kind to a file the project held before the kind was added", async() => {
    const model = seed[kModelPath];
    assert.ok(model !== undefined && typeof model !== "function" && model.content !== undefined);
    const { server, alice, projectUrl, packagesUrl } = await openCastle({
      files: {
        [kModelPath]: await model.content()
      }
    });
    await using _server = server;
    const archiveUrl = new URL("archive", projectUrl);
    assert.equal(await archivedKind(alice, archiveUrl), "binary");

    const { revision } = await readSettings(alice, projectUrl);
    await postJson(alice, packagesUrl, { revision, name: kModelEditor });

    assert.equal(await archivedKind(alice, archiveUrl), "voxelmodel");
  });

  test("refuses an addition made on settings another one changed", async() => {
    const { server, file, alice, projectUrl, packagesUrl } = await openCastle({
      sections: {
        editors: [],
        kinds: {}
      }
    });
    await using _server = server;
    const { revision } = await readSettings(alice, projectUrl);

    const responses = await Promise.all([
      postJson(alice, packagesUrl, { revision, name: kMapEditor }),
      postJson(alice, packagesUrl, { revision, name: kModelEditor })
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [204, 409]
    );
    const saved = JSON.parse(await fs.readFile(file, "utf8"));
    const settings = await readSettings(alice, projectUrl);
    assert.equal(settings.editors.length, 1);
    assert.deepEqual(settings.editors, saved.editors);
  });

  test("refuses members and packages the build lacks or the project lists", async() => {
    const { server, url, file, alice, projectUrl, packagesUrl } = await openCastle();
    await using _server = server;
    const bob = browser(new URL(`p/castle${ACCOUNTS_URL_PATH}`, url));
    await bob.client.register("Bob", FOLDER_PASSWORD);
    const { revision } = await readSettings(alice, projectUrl);
    const before = await fs.readFile(file, "utf8");

    const statuses = [
      await postJson(alice, packagesUrl, { revision, name: "@jolly-pixel/editor.terrain" }),
      await postJson(alice, packagesUrl, { revision, name: kMapEditor }),
      await postJson(bob, packagesUrl, { revision, name: kModelEditor })
    ].map((response) => response.status);

    assert.deepEqual(statuses, [400, 400, 403]);
    assert.equal(await fs.readFile(file, "utf8"), before);
  });
});

async function readSettings(
  account: ServerBrowser,
  projectUrl: URL
): Promise<ProjectSettingsReply> {
  const response = await account.fetch(new URL("settings", projectUrl));
  assert.equal(response.status, 200);

  return projectSettingsReplySchema.parse(await response.json());
}

async function archivedKind(
  account: ServerBrowser,
  archiveUrl: URL
): Promise<string | undefined> {
  const response = await account.fetch(archiveUrl);

  return readAssetArchive(new Uint8Array(await response.arrayBuffer()))
    .unwrap()
    .assets
    .find((asset) => asset.path === kModelPath)
    ?.kind;
}
