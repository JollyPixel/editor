// Import Node.js Dependencies
import { once } from "node:events";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { LAUNCH_ELEMENT_ID } from "@jolly-pixel/asset-server";
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";

// Import Internal Dependencies
import { NO_SHELL_PREFERENCES } from "#src/preferences/PreferenceScopes.ts";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";
import { ProjectHosting } from "#src/projects/node/ProjectHosting.ts";
import { JollyServer } from "#src/server/node/JollyServer.ts";
import {
  SHARES_URL_PATH,
  VIEW_PAGES_PREFIX,
  createdShareReplySchema
} from "#src/shares/api.ts";
import {
  EDITOR_HTML,
  HostedServer,
  MAP_EDITOR,
  SHELL_HTML
} from "../../helpers/HostedServer.ts";
import {
  assertFailure,
  requestStatus,
  requestUpgrade,
  sendJson
} from "../../helpers/requests.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kPublicHost = "studio.example.com";

describe("JollyServer", () => {
  test("serves the shell, its editor pages, the manifest and the API on one port", async() => {
    await using server = await HostedServer.open({ single: true });

    const manifest = await fetch(new URL(PROJECT_MANIFEST_FILE, server.url));

    assert.equal(await (await fetch(server.url)).text(), SHELL_HTML);
    assert.equal(
      await (await fetch(new URL("editors/voxel-map/", server.url))).text(),
      EDITOR_HTML
    );
    assert.equal((await fetch(new URL("editors/unknown/", server.url))).status, 404);
    assert.deepEqual(
      ProjectManifest.parse(await manifest.json()).editors
        .map((editor) => [editor.name, editor.package, editor.kinds]),
      [["voxel-map", MAP_EDITOR, ["voxelmap"]]]
    );
    await assertFailure(await fetch(new URL("api/unknown", server.url)), 404, "not-found");
  });

  test("answers a share link with the editor page, its base and launch first, until revoked", async() => {
    await using server = await HostedServer.open({ single: true });
    const alice = await server.signedIn();
    const sharesUrl = new URL(SHARES_URL_PATH, server.url);
    const created = await sendJson(alice, sharesUrl, {
      assetId: "map-overworld",
      lifetime: "1d"
    });
    const { link } = createdShareReplySchema.parse(await created.json());
    const pageUrl = new URL(VIEW_PAGES_PREFIX + link.token, server.url);

    const page = await fetch(pageUrl);

    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    const [, launch, rest] = (await page.text()).match(new RegExp(
      "<head><base href=\"../editors/voxel-map/\">" +
      `<script type="application/json" id="${LAUNCH_ELEMENT_ID}">(.*?)</script>(.*)$`
    )) ?? assert.fail("the base and the launch come first");
    assert.deepEqual(JSON.parse(launch), {
      target: "map-overworld",
      credential: link.token,
      socket: `..${DEFAULT_WEBSOCKET_PATH}`
    });
    assert.ok(rest.includes("./assets/index.js"));

    await alice.fetch(new URL(link.id, sharesUrl), { method: "DELETE" });
    for (const url of [pageUrl, new URL("unknown", pageUrl)]) {
      const refused = await fetch(url);

      assert.equal(refused.status, 404);
      assert.equal(refused.headers.get("cache-control"), "no-store");
    }
  });

  test("answers HTTP and WebSocket upgrades only for an allowed host, on the socket path", async() => {
    await using server = await HostedServer.open({
      single: true,
      allowedHosts: [kPublicHost]
    });

    for (const [host, path, status, upgradeStatus] of [
      [kPublicHost, DEFAULT_WEBSOCKET_PATH, 200, 101],
      ["elsewhere.example.com", DEFAULT_WEBSOCKET_PATH, 403, 403],
      [kPublicHost, "/elsewhere", 200, 404]
    ] as const) {
      const response = await requestUpgrade(new URL(path, server.url), { host });
      response.socket.destroy();

      assert.equal(response.statusCode, upgradeStatus, `${host}${path}`);
      assert.equal(
        await requestStatus(server.url, { method: "GET", headers: { host }, body: "" }),
        status,
        host
      );
    }
  });

  test("closes while a WebSocket is still open", { timeout: 10_000 }, async() => {
    await using server = await HostedServer.open({ single: true });
    const { socket } = await requestUpgrade(new URL(DEFAULT_WEBSOCKET_PATH, server.url));
    const closed = once(socket, "close");

    await server.close();
    await closed;
  });

  test("refuses to open without a built shell or its manifest", async() => {
    await using folder = await TempFolder.create();
    await folder.write("unbuilt/index.html", SHELL_HTML);

    for (const shell of ["missing", "unbuilt"]) {
      await assert.rejects(JollyServer.open({
        hosting: ProjectHosting.single(folder.path),
        openProject: () => Promise.reject(new Error("no project opens")),
        shell: folder.join(shell),
        backend: {
          preferences: NO_SHELL_PREFERENCES
        }
      }), /build the studio before serving it/, shell);
    }
  });

  test("answers a project whose packages the shell lacks with their names", async() => {
    await using server = await HostedServer.open({
      single: true,
      files: {
        [`shell/${PROJECT_MANIFEST_FILE}`]: {
          editors: [],
          kinds: [],
          kindPackages: [],
          maxContentBytes: 1
        }
      }
    });

    const page = await fetch(server.url);

    assert.equal(page.status, 503);
    assert.match(
      await page.text(),
      /lacks the editors voxel-map and the kinds @jolly-pixel\/asset\.voxel-map$/
    );
  });
});

describe("JollyServer over a projects folder", () => {
  test("serves each project of a folder under its slug", async() => {
    await using server = await HostedServer.open({ projects: { castle: {}, forest: {} } });

    const home = await fetch(server.url, { redirect: "manual" });
    const bare = await fetch(new URL("p/castle?tab=map", server.url), { redirect: "manual" });
    const upgrade = await requestUpgrade(server.projectUrl(DEFAULT_WEBSOCKET_PATH));
    upgrade.socket.destroy();

    assert.deepEqual([home.status, home.headers.get("location")], [302, "/projects/"]);
    assert.deepEqual([bare.status, bare.headers.get("location")], [308, "/p/castle/?tab=map"]);
    assert.equal(await (await fetch(server.projectUrl("/"))).text(), SHELL_HTML);
    assert.equal(upgrade.statusCode, 101);
    for (const [slug, status] of [["forest", 200], ["moon", 404]] as const) {
      const manifest = await fetch(server.projectUrl(`/${PROJECT_MANIFEST_FILE}`, slug));

      assert.equal(manifest.status, status, slug);
    }
  });

  test("signs an account in once and lets it join another project in place", async() => {
    await using server = await HostedServer.open({
      projects: {
        castle: {},
        forest: {},
        keep: { access: { join: "invite" } }
      }
    });
    await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const [forest, keep] = ["forest", "keep"].map((slug) => bob.at(slug));

    await assert.rejects(forest.me(), { code: "membership-required" });
    const joined = await forest.join();
    assert.ok(joined.status === "active");
    assert.equal(joined.account.username, "Bob");
    assert.equal((await forest.me())?.username, "Bob");
    await assert.rejects(keep.join(), { code: "invitation-required" });
  });

  test("signs an account in at the root for the projects page", async() => {
    await using server = await HostedServer.open();
    await server.signedIn("Alice");
    const visitor = server.rootVisitor();

    assert.equal(await visitor.client.me(), null);
    const account = await visitor.client.login("Alice", "correct horse");

    assert.equal(account.username, "Alice");
    assert.deepEqual(await visitor.client.me(), account);
    assert.deepEqual((await server.listed(visitor)).projects.map(({ slug }) => slug), ["castle"]);
  });

  test("lets the first account claim a server without projects at the root", async() => {
    await using server = await HostedServer.open({ projects: {} });
    const alice = server.rootVisitor();

    const { account, claimed, projects } = await server.listed();
    assert.deepEqual([account, claimed, projects], [null, false, []]);
    assert.equal((await alice.client.register("Alice", "correct horse")).status, "active");
    assert.partialDeepStrictEqual(await server.listed(alice), {
      account: {
        username: "Alice",
        owner: true
      },
      claimed: true
    });
    assert.equal((await sendJson(alice, server.projectsUrl, { slug: "moon" })).status, 201);
    await assert.rejects(
      server.rootVisitor().client.register("Bob", "correct horse"),
      { code: "server-claimed" }
    );
  });
});
