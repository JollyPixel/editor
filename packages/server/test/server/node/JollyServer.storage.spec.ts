// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { readAssetArchive } from "@jolly-pixel/asset-server";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { HostedServer } from "../../helpers/HostedServer.ts";
import { MemoryAssetStorage } from "../../helpers/MemoryAssetStorage.ts";
import { projectArchive } from "../../helpers/projectArchive.ts";
import { sendJson } from "../../helpers/requests.ts";
import { testSeed } from "../../helpers/testProject.ts";

// CONSTANTS
const kCastleId = randomUUID();

describe("JollyServer — asset storage", () => {
  test("keeps a project's assets by its id, through a rename", async() => {
    const assetStorage = new MemoryAssetStorage();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      assetStorage
    });
    const alice = await server.signedIn("Alice");
    const seeded = Object.keys(await testSeed()).sort();
    await server.archive(alice);

    const renamed = await sendJson(
      alice,
      new URL("castle/rename", server.projectsUrl),
      { slug: "keep" }
    );
    assert.equal(renamed.status, 204);
    const { assets } = await server.archive(alice, "keep");

    assert.deepEqual([...assetStorage.sources.keys()], [kCastleId]);
    assert.deepEqual(await assetStorage.open(kCastleId).list(), seeded);
    assert.deepEqual(assets.map(({ path }) => path).sort(), seeded);
    assert.deepEqual(
      await fs.readdir(server.folder.join("projects", "keep")),
      [".jollypixel"]
    );
  });

  test("imports nothing changed directly in the storage", async() => {
    const assetStorage = new MemoryAssetStorage();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      assetStorage
    });
    const alice = await server.signedIn("Alice");
    const { assets } = await server.archive(alice);
    await assetStorage.open(kCastleId).write("stray.png", new Uint8Array([1]));

    await sendJson(
      alice,
      new URL("castle/rename", server.projectsUrl),
      { slug: "keep" }
    );

    assert.deepEqual((await server.archive(alice, "keep")).assets, assets);
  });

  test("downloads an archived project without its storage", async() => {
    const assetStorage = new MemoryAssetStorage();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      assetStorage
    });
    const alice = await server.signedIn("Alice");
    const { assets } = await server.archive(alice);
    await sendJson(alice, new URL("castle/archive", server.projectsUrl), {});
    const [{ id }] = (await server.listed(alice)).archives;
    const emptied = new MemoryAssetSource();
    assetStorage.sources.set(kCastleId, emptied);

    const download = await alice.fetch(
      new URL(`archives/${id}/download`, server.projectsUrl)
    );

    const downloaded = readAssetArchive(
      new Uint8Array(await download.arrayBuffer())
    ).unwrap();
    assert.deepEqual(downloaded.assets, assets);
    assert.equal(await emptied.exists(".jollypixel/.gitignore"), false);
  });

  test("keeps nothing of a failed import", async() => {
    const assetStorage = new MemoryAssetStorage();
    const opened: string[] = [];
    const open = assetStorage.open.bind(assetStorage);
    assetStorage.open = (projectId) => {
      opened.push(projectId);

      return open(projectId);
    };
    await using server = await HostedServer.open({
      projects: {},
      inMemory: false,
      assetStorage
    });
    const { client, fetch } = server.rootVisitor();
    await client.register("Alice", "correct horse");

    const imported = await fetch(new URL("broken/import", server.projectsUrl), {
      method: "POST",
      headers: {
        "content-type": "application/zip"
      },
      body: projectArchive({ version: 0 })
    });

    assert.equal(imported.status, 400);
    assert.equal(opened.length, 1);
    assert.equal(assetStorage.sources.size, 0);
  });

  test("leaves its storage alone in memory", async() => {
    const assetStorage = new MemoryAssetStorage();
    await using server = await HostedServer.open({ assetStorage });

    await server.archive(await server.signedIn("Alice"));

    assert.equal(assetStorage.sources.size, 0);
  });
});
