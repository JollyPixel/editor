// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { EVENTS_DB_PATH } from "@jolly-pixel/asset-server";
import { databaseFiles } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import {
  HostedServer,
  type HostedServerOptions
} from "../../helpers/HostedServer.ts";
import { sendJson } from "../../helpers/requests.ts";
import { S3Storage } from "../../helpers/S3Storage.ts";

// CONSTANTS
const kCastleId = randomUUID();
const kForestId = randomUUID();

function hosted(
  storage: S3Storage,
  options: HostedServerOptions
): Promise<HostedServer> {
  return HostedServer.open({
    inMemory: false,
    projectStorage: storage.projects,
    ...options
  });
}

describe("JollyServer — recovery from the project storage", () => {
  for (const hosting of ["folder", "single"] as const) {
    const recovery = hosting === "single" ? "the single project" : "every project";
    test(`brings back ${recovery} of a lost disk`, async(t) => {
      t.mock.method(console, "info", () => undefined);
      await using storage = await S3Storage.open();
      let assets;
      {
        await using server = await hosted(storage, {
          projects: { castle: { id: kCastleId, access: { join: "open", description: "Tall" } } },
          hosting
        });
        ({ assets } = await server.archive(await server.signedIn("Alice")));
      }
      for (const key of storage.service.objects.keys()) {
        if (key.includes("/assets/")) {
          storage.service.objects.delete(key);
        }
      }

      await using server = await hosted(storage, {
        projects: {},
        hosting
      });
      const recovered = await server.archive(await server.signedIn("Alice"));

      assert.ok(assets.length > 0);
      assert.deepEqual(recovered.assets, assets);
      assert.match(
        await fs.readFile(server.folder.join("projects/castle/.jollypixel/project.json"), "utf8"),
        /"description": "Tall"/
      );
    });
  }

  test("restores a lost event log, and keeps the ids of the assets", async() => {
    await using storage = await S3Storage.open();
    await using server = await hosted(storage, {
      projects: { castle: { id: kCastleId } }
    });
    const alice = await server.signedIn("Alice");
    const { assets } = await server.archive(alice);
    await sendJson(alice, new URL("castle/rename", server.projectsUrl), { slug: "keep" });
    for (const file of databaseFiles(EVENTS_DB_PATH)) {
      await fs.rm(server.folder.join("projects/keep", file), { force: true });
    }

    assert.deepEqual((await server.archive(alice, "keep")).assets, assets);
  });

  test("recovers renamed projects under their name, and leaves archived ones", async(t) => {
    t.mock.method(console, "info", () => undefined);
    await using storage = await S3Storage.open();
    {
      await using server = await hosted(storage, {
        projects: {
          castle: { id: kCastleId },
          forest: { id: kForestId }
        }
      });
      const alice = await server.signedIn("Alice");
      await server.archive(alice, "forest");
      await sendJson(alice, new URL("castle/rename", server.projectsUrl), { slug: "keep" });
      await sendJson(alice, new URL("forest/archive", server.projectsUrl), {});
    }

    await using server = await hosted(storage, { projects: {} });

    const recovered = await new ProjectFolder(server.folder.join("projects")).list();
    assert.deepEqual(recovered.map(({ slug }) => slug), ["keep"]);
  });

  test("recovers the projects it lost next to one it still has", async(t) => {
    t.mock.method(console, "info", () => undefined);
    await using storage = await S3Storage.open();
    {
      await using server = await hosted(storage, {
        projects: { castle: { id: kCastleId } }
      });
      await server.archive(await server.signedIn("Alice"));
    }

    await using server = await hosted(storage, {
      projects: { forest: { id: kForestId } }
    });

    const kept = await new ProjectFolder(server.folder.join("projects")).list();
    assert.deepEqual(kept.map(({ slug }) => slug), ["castle", "forest"]);
  });

  test("starts without its storage only when it holds a project", async(t) => {
    const errors = t.mock.method(console, "error", () => undefined);
    await using storage = await S3Storage.open();
    storage.service.refuses = /^/;

    await assert.rejects(hosted(storage, { projects: {} }));
    assert.equal(errors.mock.callCount(), 0);

    await using _server = await hosted(storage, {
      projects: { castle: { id: kCastleId } }
    });
    assert.match(errors.mock.calls[0].arguments[0], /not searched for lost projects/);
  });

  test("records a project as archived only while no folder holds its id", async() => {
    await using storage = await S3Storage.open();
    await using server = await hosted(storage, {
      projects: {
        castle: { id: kCastleId },
        copy: { id: kCastleId }
      }
    });
    const alice = await server.signedIn("Alice");
    await server.archive(alice);

    await sendJson(alice, new URL("copy/archive", server.projectsUrl), {});
    assert.deepEqual(await storage.recorded(), [["castle", false]]);

    await sendJson(alice, new URL("castle/archive", server.projectsUrl), {});
    assert.deepEqual(await storage.recorded(), [["castle", true]]);

    const { archives } = await server.listed(alice);
    const castle = archives.find(({ slug }) => slug === "castle");
    await sendJson(
      alice,
      new URL(`archives/${castle?.id}/restore`, server.projectsUrl),
      { slug: "keep" }
    );
    assert.deepEqual(await storage.recorded(), [["keep", false]]);
  });
});
