// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { readAssetArchive } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { HostedServer } from "../../helpers/HostedServer.ts";
import {
  PROJECT_URL_PATH,
  projectSettingsReplySchema
} from "#src/project/api.ts";
import { projectArchive } from "../../helpers/projectArchive.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";
import { sendJson } from "../../helpers/requests.ts";
import { S3Storage } from "../../helpers/S3Storage.ts";
import { testSeed } from "../../helpers/testProject.ts";

// CONSTANTS
const kCastleId = randomUUID();

describe("JollyServer — project storage", () => {
  test("keeps a project's assets by its id, through a rename", async() => {
    await using storage = await S3Storage.open();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      projectStorage: storage.projects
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

    assert.deepEqual(storage.projectIds(), [kCastleId]);
    assert.deepEqual(await storage.projects.assets(kCastleId).list(), seeded);
    assert.deepEqual(assets.map(({ path }) => path).sort(), seeded);
    assert.deepEqual(
      await fs.readdir(server.folder.join("projects", "keep")),
      [".jollypixel"]
    );
  });

  test("imports nothing changed directly in the storage", async() => {
    await using storage = await S3Storage.open();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      projectStorage: storage.projects
    });
    const alice = await server.signedIn("Alice");
    const { assets } = await server.archive(alice);
    await storage.projects.assets(kCastleId).write("stray.png", new Uint8Array([1]));

    await sendJson(
      alice,
      new URL("castle/rename", server.projectsUrl),
      { slug: "keep" }
    );

    assert.deepEqual((await server.archive(alice, "keep")).assets, assets);
  });

  test("downloads an archived project without its storage", async() => {
    await using storage = await S3Storage.open();
    await using server = await HostedServer.open({
      projects: { castle: { id: kCastleId } },
      inMemory: false,
      projectStorage: storage.projects
    });
    const alice = await server.signedIn("Alice");
    const { assets } = await server.archive(alice);
    await sendJson(alice, new URL("castle/archive", server.projectsUrl), {});
    const [{ id }] = (await server.listed(alice)).archives;
    storage.service.objects.clear();

    const download = await alice.fetch(
      new URL(`archives/${id}/download`, server.projectsUrl)
    );

    const downloaded = readAssetArchive(
      new Uint8Array(await download.arrayBuffer())
    ).unwrap();
    assert.deepEqual(downloaded.assets, assets);
    assert.equal(storage.service.objects.size, 0);
  });

  test("keeps nothing of a failed import", async() => {
    await using storage = await S3Storage.open();
    await using server = await HostedServer.open({
      projects: {},
      inMemory: false,
      projectStorage: storage.projects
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
    assert.equal(storage.service.objects.size, 0);
  });

  test("records each settings change", async() => {
    await using storage = await S3Storage.open();
    const links = ["https://jollypixel.com/castle"];
    {
      await using server = await HostedServer.open({
        projects: { castle: { id: kCastleId } },
        inMemory: false,
        projectStorage: storage.projects
      });
      const alice = await server.signedIn("Alice");
      const url = server.projectUrl(`${PROJECT_URL_PATH}settings`);
      const { revision } = projectSettingsReplySchema.parse(
        await (await alice.fetch(url)).json()
      );
      const changed = await sendJson(alice, url, {
        revision,
        sections: { links }
      }, { method: "PUT" });
      assert.equal(changed.status, 200);
    }

    const { readable: [record] } = await storage.projects.records();
    assert.deepEqual(record.file.links, links);
  });

  test("closes without its storage, saying which project failed to replicate", async() => {
    const log = recordingLogger();
    await using storage = await S3Storage.open();
    storage.service.refuses = /^PUT .*\/events\//;
    {
      await using server = await HostedServer.open({
        logger: log.logger,
        projects: { castle: { id: kCastleId } },
        inMemory: false,
        projectStorage: storage.projects
      });
      await server.archive(await server.signedIn("Alice"));
    }

    assert.partialDeepStrictEqual(
      log.logs.find(({ message }) => message === "events not replicated")?.fields,
      {
        project: "castle",
        projectId: kCastleId
      }
    );
  });

  test("leaves its storage alone in memory", async() => {
    await using storage = await S3Storage.open();
    await using server = await HostedServer.open({
      projectStorage: storage.projects
    });

    await server.archive(await server.signedIn("Alice"));

    assert.equal(storage.service.objects.size, 0);
  });
});
