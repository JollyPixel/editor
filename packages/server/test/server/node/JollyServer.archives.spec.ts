// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ACCOUNTS_URL_PATH } from "@jolly-pixel/accounts";
import {
  ASSET_ARCHIVE_MANIFEST_PATH,
  ASSET_ARCHIVE_VERSION,
  readAssetArchive
} from "@jolly-pixel/asset-server";
import {
  strToU8,
  zipSync
} from "fflate";

// Import Internal Dependencies
import {
  PROJECTS_URL_PATH,
  projectsReplySchema,
  type ProjectsReply
} from "#src/projects/api.ts";
import { browser } from "#src/testing.ts";
import {
  FOLDER_PASSWORD,
  FolderServers,
  listProjects,
  postJson,
  type ServerBrowser
} from "../../helpers/folderServer.ts";

describe("JollyServer archived projects", () => {
  let servers: FolderServers;

  before(async() => {
    servers = await FolderServers.create();
  });

  after(async() => {
    await servers.remove();
  });

  test("archives a project, downloads it and restores it with its members and assets", async() => {
    await using server = await servers.open({
      archives: "open",
      forest: "open"
    }, {
      inMemory: false
    });
    const url = await server.listen(0, "127.0.0.1");
    const accounts = new URL(`p/archives${ACCOUNTS_URL_PATH}`, url);
    const alice = browser(accounts);
    await alice.client.register("Alice", FOLDER_PASSWORD);
    const bob = browser(accounts);
    await bob.client.register("Bob", FOLDER_PASSWORD);
    const projectsUrl = new URL(`.${PROJECTS_URL_PATH}`, url);
    const exported = await alice.fetch(new URL("p/archives/api/project/archive", url));
    const assets = archivedAssets(await exported.arrayBuffer());

    const archived = await postJson(alice, new URL("archives/archive", projectsUrl), {});
    assert.equal(archived.status, 204);
    const reply = await readReply(alice, projectsUrl);
    assert.deepEqual(reply.projects.map((project) => project.slug), ["forest"]);
    assert.deepEqual(
      reply.archives.map((archive) => [archive.slug, archive.expiresAt]),
      [["archives", null]]
    );
    assert.equal((await fetch(new URL("p/archives/", url))).status, 404);

    const archiveUrl = new URL(`archives/${reply.archives[0].id}/`, projectsUrl);
    const download = await alice.fetch(new URL("download", archiveUrl));
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition") ?? "", /archives\.zip/);
    assert.ok(assets.length > 0);
    assert.deepEqual(archivedAssets(await download.arrayBuffer()), assets);

    const taken = await postJson(alice, new URL("restore", archiveUrl), { slug: "forest" });
    const restored = await postJson(alice, new URL("restore", archiveUrl), { slug: "castle" });
    assert.deepEqual([taken.status, restored.status], [409, 204]);
    assert.deepEqual((await readReply(alice, projectsUrl)).archives, []);
    assert.deepEqual(
      (await listProjects(bob, projectsUrl)).map(
        (project) => [project.slug, project.membership?.status]
      ),
      [["castle", "active"]]
    );
    const restoredExport = await alice.fetch(new URL("p/castle/api/project/archive", url));
    assert.deepEqual(archivedAssets(await restoredExport.arrayBuffer()), assets);
  });

  test("deletes a project into the archives with an end date", async() => {
    await using server = await servers.open({ castle: "open" });
    const url = await server.listen(0, "127.0.0.1");
    const alice = browser(new URL(`p/castle${ACCOUNTS_URL_PATH}`, url));
    await alice.client.register("Alice", FOLDER_PASSWORD);
    const projectsUrl = new URL(`.${PROJECTS_URL_PATH}`, url);

    const removed = await alice.fetch(new URL("castle", projectsUrl), { method: "DELETE" });

    assert.equal(removed.status, 204);
    const { projects, archives } = await readReply(alice, projectsUrl);
    assert.deepEqual(projects, []);
    assert.equal(archives.length, 1);
    assert.notEqual(archives[0].expiresAt, null);
  });

  test("keeps no folder of an import that failed", async() => {
    await using server = await servers.open({ castle: "open" });
    const url = await server.listen(0, "127.0.0.1");
    const alice = browser(new URL(`p/castle${ACCOUNTS_URL_PATH}`, url));
    await alice.client.register("Alice", FOLDER_PASSWORD);
    const projectsUrl = new URL(`.${PROJECTS_URL_PATH}`, url);

    const imported = await alice.fetch(new URL("broken/import", projectsUrl), {
      method: "POST",
      headers: {
        "content-type": "application/zip"
      },
      body: zipSync({
        [ASSET_ARCHIVE_MANIFEST_PATH]: strToU8(JSON.stringify({
          version: ASSET_ARCHIVE_VERSION,
          assets: [],
          missing: [],
          project: {
            version: 0
          }
        }))
      })
    });

    assert.equal(imported.status, 400);
    const { projects, archives } = await readReply(alice, projectsUrl);
    assert.deepEqual(projects.map((project) => project.slug), ["castle"]);
    assert.deepEqual(archives, []);
  });

  test("shows archived projects to the owner alone, who alone manages them", async() => {
    await using server = await servers.open({
      castle: "open",
      forest: "open"
    });
    const url = await server.listen(0, "127.0.0.1");
    const accounts = new URL(`p/castle${ACCOUNTS_URL_PATH}`, url);
    const alice = browser(accounts);
    await alice.client.register("Alice", FOLDER_PASSWORD);
    const bob = browser(accounts);
    await bob.client.register("Bob", FOLDER_PASSWORD);
    const projectsUrl = new URL(`.${PROJECTS_URL_PATH}`, url);
    await postJson(alice, new URL("forest/archive", projectsUrl), {});
    const { archives } = await readReply(alice, projectsUrl);
    const archiveUrl = new URL(`archives/${archives[0].id}`, projectsUrl);

    const refused = [
      await postJson(bob, new URL("castle/archive", projectsUrl), {}),
      await postJson(bob, new URL(`${archiveUrl}/restore`), { slug: "forest" }),
      await bob.fetch(new URL(`${archiveUrl}/download`)),
      await bob.fetch(archiveUrl, { method: "DELETE" })
    ];

    assert.deepEqual(refused.map((response) => response.status), [403, 403, 403, 403]);
    assert.deepEqual((await readReply(bob, projectsUrl)).archives, []);
    assert.deepEqual((await readReply(alice, projectsUrl)).archives, archives);
    const unknown = await alice.fetch(
      new URL("archives/00000000-0000-4000-8000-000000000000", projectsUrl),
      { method: "DELETE" }
    );
    assert.equal(unknown.status, 404);
  });
});

async function readReply(
  account: Pick<ServerBrowser, "fetch">,
  url: URL
): Promise<ProjectsReply> {
  const response = await account.fetch(url);

  return projectsReplySchema.parse(await response.json());
}

function archivedAssets(
  bytes: ArrayBuffer
): string[] {
  return readAssetArchive(new Uint8Array(bytes)).unwrap().assets
    .map((asset) => asset.id)
    .sort();
}
