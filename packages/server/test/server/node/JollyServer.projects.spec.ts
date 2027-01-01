// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  readAssetArchive,
  type AssetArchive
} from "@jolly-pixel/asset-server";
import { DEFAULT_PHYSICS } from "@jolly-pixel/game";

// Import Internal Dependencies
import { PROJECT_URL_PATH } from "#src/project/api.ts";
import { PROJECT_MANIFEST_FILE } from "#src/project/ProjectManifest.ts";
import type { ProjectsReply } from "#src/projects/api.ts";
import {
  HostedServer,
  MAP_EDITOR
} from "../../helpers/HostedServer.ts";
import { projectArchive } from "../../helpers/projectArchive.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";

// CONSTANTS
const kSpectator = {
  status: "active",
  role: "spectator"
};
const kPhysics = {
  ...DEFAULT_PHYSICS,
  engine: "box3d"
};

function memberships(
  { projects }: ProjectsReply
): unknown[] {
  return projects.map(({ slug, membership }) => [slug, membership]);
}

function assetIds(
  { assets }: AssetArchive
): string[] {
  return assets.map((asset) => asset.id).sort();
}

describe("JollyServer projects", () => {
  test("lists each account's projects and lets the owner alone create one", async() => {
    await using server = await HostedServer.open({
      projects: {
        castle: {},
        forest: { access: { join: "request" } }
      }
    });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    await bob.at("forest").join();

    assert.equal((await sendJson(alice, server.projectsUrl, { slug: "moon" })).status, 201);
    await assertFailure(await sendJson(bob, server.projectsUrl, { slug: "sun" }), 403, "refused");

    const access = {
      listed: false,
      guests: false,
      description: ""
    };
    const moon = await fetch(server.projectUrl(`/${PROJECT_MANIFEST_FILE}`, "moon"));
    assert.equal(moon.status, 200);
    assert.deepEqual(
      (await server.listed(alice)).projects.map(({ slug }) => slug),
      ["castle", "forest", "moon"]
    );
    assert.deepEqual((await server.listed(bob)).projects, [
      {
        slug: "castle",
        unavailable: null,
        membership: kSpectator,
        access: { ...access, join: "open" }
      },
      {
        slug: "forest",
        unavailable: null,
        membership: { status: "pending" },
        access: { ...access, join: "request" }
      }
    ]);
  });

  test("shows a visitor the listed projects newcomers can join, then its request", async() => {
    const forest = {
      join: "request",
      listed: true,
      guests: false,
      description: "A shared forest"
    };
    await using server = await HostedServer.open({
      projects: {
        castle: {},
        forest: { access: forest },
        keep: { access: { join: "invite", listed: true } },
        cave: { access: { join: "request", description: "A hidden cave" } },
        draft: { id: undefined }
      }
    });
    await server.signedIn("Alice");

    const { account, projects } = await server.listed();
    const bob = await server.signedIn("Bob", "forest");

    assert.equal(account, null);
    assert.deepEqual(projects, [
      {
        slug: "forest",
        unavailable: null,
        membership: null,
        access: forest
      }
    ]);
    const requested = await server.listed(bob);
    assert.equal(requested.account?.username, "Bob");
    assert.deepEqual(memberships(requested), [["forest", { status: "pending" }]]);
  });

  test("shows a visitor the listed projects open to guests, invitation or not", async() => {
    await using server = await HostedServer.open({
      projects: {
        castle: { access: { join: "invite", guests: true } },
        keep: { access: { join: "invite", listed: true, guests: true } }
      }
    });
    await server.signedIn("Alice");

    assert.deepEqual(memberships(await server.listed()), [["keep", null]]);
  });

  test("marks the projects that cannot open, for the owner and members", async() => {
    const id = randomUUID();
    await using server = await HostedServer.open({
      projects: {
        castle: { id },
        copy: { id },
        terrain: { editors: [MAP_EDITOR, "./terrain"] }
      },
      files: {
        "projects/terrain/terrain/package.json": {
          jollypixel: {
            editor: {
              name: "terrain",
              kinds: ["terrain"]
            }
          }
        }
      }
    });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");

    const marked = [
      ["castle", null],
      ["copy", "the project \"copy\" has the same id as the project \"castle\""],
      ["terrain", "the studio build lacks the editors terrain"]
    ];
    for (const [account, expected] of [[alice, marked], [bob, marked.slice(0, 2)]] as const) {
      const { projects } = await server.listed(account);

      assert.deepEqual(projects.map(({ slug, unavailable }) => [slug, unavailable]), expected);
    }
    assert.equal((await fetch(server.projectUrl("/", "terrain"))).status, 503);
  });

  test("keeps the members of a renamed project, and archives a deleted one with an end date", async() => {
    await using server = await HostedServer.open({ projects: { castle: {}, forest: {} } });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const { projectsUrl } = server;

    const renamed = await sendJson(alice, new URL("castle/rename", projectsUrl), { slug: "keep" });
    const taken = await sendJson(alice, new URL("keep/rename", projectsUrl), { slug: "forest" });
    const removed = await alice.confirmed.fetch(new URL("forest", projectsUrl), {
      method: "DELETE"
    });

    assert.deepEqual([renamed.status, taken.status, removed.status], [204, 409, 204]);
    assert.deepEqual(memberships(await server.listed(bob)), [["keep", kSpectator]]);
    const { projects, archives } = await server.listed(alice);
    assert.deepEqual(projects.map(({ slug }) => slug), ["keep"]);
    assert.deepEqual(archives.map(({ slug }) => slug), ["forest"]);
    assert.notEqual(archives[0].expiresAt, null);
    assert.equal((await fetch(server.projectUrl("/"))).status, 404);
    assert.equal((await fetch(server.projectUrl("/", "keep"))).status, 200);
  });

  test("archives a project, downloads it and restores it with its members and assets", async() => {
    await using server = await HostedServer.open({
      projects: { castle: {}, forest: {} },
      inMemory: false
    });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const { projectsUrl } = server;
    const assets = assetIds(await server.archive(alice));
    assert.ok(assets.length > 0);

    const archived = await sendJson(alice, new URL("castle/archive", projectsUrl), {});

    assert.equal(archived.status, 204);
    const { projects, archives } = await server.listed(alice);
    assert.deepEqual(projects.map(({ slug }) => slug), ["forest"]);
    assert.deepEqual(archives.map(({ slug, expiresAt }) => [slug, expiresAt]), [["castle", null]]);
    assert.equal((await fetch(server.projectUrl("/"))).status, 404);

    const archiveUrl = new URL(`archives/${archives[0].id}/`, projectsUrl);
    const download = await alice.fetch(new URL("download", archiveUrl));
    assert.equal(download.status, 200);
    assert.match(download.headers.get("content-disposition") ?? "", /castle\.zip/);
    const downloaded = readAssetArchive(new Uint8Array(await download.arrayBuffer())).unwrap();
    assert.deepEqual(assetIds(downloaded), assets);

    for (const [slug, status] of [["forest", 409], ["keep", 204]] as const) {
      const restored = await sendJson(alice, new URL("restore", archiveUrl), { slug });

      assert.equal(restored.status, status, slug);
    }
    assert.deepEqual((await server.listed(alice)).archives, []);
    assert.deepEqual(memberships(await server.listed(bob)), [["keep", kSpectator]]);
    assert.deepEqual(assetIds(await server.archive(alice, "keep")), assets);
  });

  test("lets the owner alone manage projects and see the archived ones", async() => {
    await using server = await HostedServer.open({ projects: { castle: {}, forest: {} } });
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const { projectsUrl } = server;
    await sendJson(alice, new URL("forest/archive", projectsUrl), {});
    const { archives } = await server.listed(alice);
    const archive = `archives/${archives[0].id}`;

    for (const [method, path, body] of [
      ["DELETE", "castle"],
      ["POST", "castle/rename", { slug: "keep" }],
      ["POST", "castle/archive", {}],
      ["POST", `${archive}/restore`, { slug: "forest" }],
      ["GET", `${archive}/download`],
      ["DELETE", archive]
    ] as const) {
      const url = new URL(path, projectsUrl);
      const response = body === undefined ?
        await bob.fetch(url, { method }) :
        await sendJson(bob, url, body);

      await assertFailure(response, 403, "refused");
    }
    assert.deepEqual((await server.listed(bob)).archives, []);
    assert.deepEqual((await server.listed(alice)).archives, archives);
    const unknown = new URL(`archives/${randomUUID()}`, projectsUrl);
    await assertFailure(await alice.confirmed.fetch(unknown, { method: "DELETE" }), 404, "not-found");
  });

  test("imports an archive as a project holding only its assets and settings, else keeps none", async() => {
    await using server = await HostedServer.open({ projects: { castle: { physics: kPhysics } } });
    const alice = await server.signedIn("Alice");
    const exported = await alice.fetch(server.projectUrl(`${PROJECT_URL_PATH}archive`));

    for (const [slug, body, status] of [
      ["restored", await exported.arrayBuffer(), 201],
      ["empty", projectArchive({ version: 1, sections: { physics: kPhysics } }), 201],
      ["broken", new Uint8Array([1, 2, 3]), 400],
      ["invalid", projectArchive({ version: 0 }), 400]
    ] as const) {
      const imported = await alice.fetch(new URL(`${slug}/import`, server.projectsUrl), {
        method: "POST",
        headers: {
          "content-type": "application/zip"
        },
        body
      });

      assert.equal(imported.status, status, slug);
    }

    const { projects, archives } = await server.listed(alice);
    assert.deepEqual(projects.map(({ slug }) => slug), ["castle", "empty", "restored"]);
    assert.deepEqual(archives, []);
    const assets = assetIds(await server.archive(alice));
    assert.ok(assets.length > 0);
    for (const [slug, expected] of [["restored", assets], ["empty", []]] as const) {
      const sections = await alice.fetch(server.projectUrl(`${PROJECT_URL_PATH}sections`, slug));

      assert.deepEqual(assetIds(await server.archive(alice, slug)), expected, slug);
      assert.deepEqual((await sections.json()).physics, kPhysics, slug);
    }
  });
});
