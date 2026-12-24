// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  createVoxelModelFile,
  VOXEL_MODEL_FILE
} from "@jolly-pixel/asset.voxel-model";
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import {
  AUDIT_URL_PATH,
  auditPageSchema
} from "#src/audit/api.ts";
import {
  PROJECT_URL_PATH,
  projectSettingsReplySchema,
  type ProjectSettingsReply
} from "#src/project/api.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";
import type { Browser } from "#src/testing.ts";
import {
  HostedServer,
  MAP_EDITOR,
  MAP_KINDS
} from "../../helpers/HostedServer.ts";
import { sendJson } from "../../helpers/requests.ts";

// CONSTANTS
const kModelEditor = "@jolly-pixel/editor.voxel-model";
const kModelKinds = "@jolly-pixel/asset.voxel-model";

async function readSettings(
  server: HostedServer,
  account: Browser
): Promise<ProjectSettingsReply> {
  const response = await account.fetch(server.projectUrl(`${PROJECT_URL_PATH}settings`));

  return projectSettingsReplySchema.parse(await response.json());
}

async function addPackage(
  server: HostedServer,
  account: Browser,
  addition: { revision: string; name: string; }
): Promise<number> {
  const url = server.projectUrl(`${PROJECT_URL_PATH}packages`);

  return (await sendJson(account, url, addition)).status;
}

function readProjectFile(
  server: HostedServer
): Promise<string> {
  return fs.readFile(server.folder.join("projects", "castle", PROJECT_FILE_PATH), "utf8");
}

describe("JollyServer project packages", () => {
  test("adds an editor of the build with its kinds to a project created before it", async() => {
    const kinds = {
      [MAP_KINDS]: {
        voxelmap: {
          chunkSize: 8
        }
      }
    };
    await using server = await HostedServer.open({
      projects: { castle: { kinds } },
      inMemory: false
    });
    const alice = await server.signedIn();
    const { available, revision } = await readSettings(server, alice);

    assert.deepEqual(available, [{ name: kModelEditor, kinds: ["Voxel model"] }]);
    assert.equal(await addPackage(server, alice, { revision, name: kModelEditor }), 204);

    const settings = await readSettings(server, alice);
    assert.deepEqual(settings.available, []);
    assert.deepEqual(settings.editors, [MAP_EDITOR, kModelEditor]);
    const manifest = await fetch(server.projectUrl(`/${PROJECT_MANIFEST_FILE}`));
    assert.deepEqual(
      ProjectManifest.parse(await manifest.json()).editors.map((editor) => editor.name),
      ["voxel-map", "voxel-model"]
    );
    assert.deepEqual(JSON.parse(await readProjectFile(server)).kinds, {
      ...kinds,
      [kModelKinds]: {}
    });
    const audit = await alice.fetch(server.projectUrl(`${AUDIT_URL_PATH}?category=settings`));
    const { rows } = auditPageSchema.parse(await audit.json());
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.ok(row.type === "settings");
    assert.deepEqual([row.actor.name, row.section, row.before, row.after], [
      "Alice",
      "packages",
      { editors: [MAP_EDITOR], kinds: [MAP_KINDS] },
      { editors: [MAP_EDITOR, kModelEditor], kinds: [MAP_KINDS, kModelKinds] }
    ]);
  });

  test("gives its kind to a file the project held before the kind was added", async() => {
    const model = createVoxelModelFile({
      texture: {
        id: "model-texture",
        kind: "pixelart"
      }
    });
    await using server = await HostedServer.open({
      files: {
        "projects/castle/old/model.voxelmodel.json": VOXEL_MODEL_FILE.encode(model)
      },
      inMemory: false
    });
    const alice = await server.signedIn();

    async function modelKind(): Promise<string | undefined> {
      const { assets } = await server.archive(alice);

      return assets.find(({ path }) => path === "old/model.voxelmodel.json")?.kind;
    }

    assert.equal(await modelKind(), "binary");
    const { revision } = await readSettings(server, alice);
    await addPackage(server, alice, { revision, name: kModelEditor });
    assert.equal(await modelKind(), "voxelmodel");
  });

  test("refuses an addition or a change made on settings another one changed", async() => {
    await using server = await HostedServer.open({
      projects: {
        castle: {
          editors: [],
          kinds: {}
        }
      }
    });
    const alice = await server.signedIn();
    const { revision } = await readSettings(server, alice);

    const statuses = await Promise.all([MAP_EDITOR, kModelEditor].map(
      (name) => addPackage(server, alice, { revision, name })
    ));

    assert.deepEqual(statuses.sort(), [204, 409]);
    const { editors, revision: current } = await readSettings(server, alice);
    const settingsUrl = server.projectUrl(`${PROJECT_URL_PATH}settings`);
    for (const [read, status] of [[revision, 409], [current, 200]] as const) {
      const response = await sendJson(alice, settingsUrl, {
        revision: read,
        sections: { links: ["https://x.com/castle"] }
      }, { method: "PUT" });

      assert.equal(response.status, status);
    }
    assert.deepEqual((await readSettings(server, alice)).links, ["https://x.com/castle"]);
    assert.equal(editors.length, 1);
    assert.deepEqual(JSON.parse(await readProjectFile(server)).editors, editors);
  });

  test("refuses members and packages the build lacks or the project lists", async() => {
    await using server = await HostedServer.open();
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const { revision } = await readSettings(server, alice);
    const before = await readProjectFile(server);

    for (const [account, name, status] of [
      [alice, "@jolly-pixel/editor.terrain", 400],
      [alice, MAP_EDITOR, 400],
      [bob, kModelEditor, 403]
    ] as const) {
      assert.equal(await addPackage(server, account, { revision, name }), status, name);
    }
    assert.equal(await readProjectFile(server), before);
  });
});
