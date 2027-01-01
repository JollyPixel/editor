// Import Node.js Dependencies
import fs from "node:fs/promises";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { DEFAULT_WEBSOCKET_PATH } from "@jolly-pixel/network";

// Import Internal Dependencies
import { INVITATIONS_URL_PATH } from "#src/invitations/api.ts";
import { PROJECT_URL_PATH } from "#src/project/api.ts";
import { PROJECT_MANIFEST_FILE } from "#src/project/ProjectManifest.ts";
import {
  HostedServer,
  SHELL_HTML
} from "../../helpers/HostedServer.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";
import {
  assertFailure,
  requestUpgrade,
  sendJson
} from "../../helpers/requests.ts";

// CONSTANTS
const kProjectsHtml = "<!DOCTYPE html><title>Projects</title>";
const kSecret = "s".repeat(32);

describe("JollyServer over a projects folder", () => {
  test("serves each project of a folder under its slug", async() => {
    await using server = await HostedServer.open({
      projects: { castle: {}, forest: {} },
      files: { "shell/projects/index.html": kProjectsHtml }
    });

    const home = await fetch(server.url, { redirect: "manual" });
    const bare = await fetch(new URL("p/castle?tab=map", server.url), { redirect: "manual" });
    const upgrade = await requestUpgrade(server.projectUrl(DEFAULT_WEBSOCKET_PATH));
    upgrade.socket.destroy();

    assert.deepEqual([home.status, home.headers.get("location")], [302, "/projects/"]);
    assert.equal(await (await fetch(server.url)).text(), kProjectsHtml);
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
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const [forest, keep] = ["forest", "keep"].map((slug) => bob.at(slug));

    await assert.rejects(forest.me(), { code: "membership-required" });
    const joined = await forest.join();
    assert.ok(joined.status === "active");
    assert.equal(joined.account.username, "Bob");
    assert.equal((await forest.me())?.username, "Bob");
    await assert.rejects(keep.join(), { code: "invitation-required" });

    const invited = await sendJson(alice.confirmed, server.projectUrl(INVITATIONS_URL_PATH, "keep"), {
      role: "member"
    });
    const { token } = await invited.json();
    const member = await bob.at("keep", token).join();
    assert.ok(member.status === "active");
    assert.equal(member.account.role, "member");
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

    await visitor.client.logout();
    assert.equal(await visitor.client.me(), null);
  });

  test("signs an account in at the root for a trusted server, with no project", async() => {
    await using server = await HostedServer.open({ trustedSignInSecret: kSecret });
    await server.signedIn("Alice");
    const body = {
      username: "Bob",
      create: true
    };
    const visitor = server.rootVisitor();
    const url = new URL("trusted", visitor.client.url);

    await assertFailure(await sendJson(visitor, url, body), 401, "unauthenticated");
    const created = await sendJson(visitor, url, body, {
      headers: {
        authorization: `Bearer ${kSecret}`
      }
    });

    assert.partialDeepStrictEqual(await created.json(), {
      status: "active",
      created: true
    });
    assert.equal((await visitor.client.me())?.username, "Bob");
    assert.deepEqual((await server.listed(visitor)).projects, []);
  });

  test("gives an archived project an end date once its owner deletes it", async() => {
    await using server = await HostedServer.open();
    const alice = await server.signedIn();
    await sendJson(alice, new URL("castle/archive", server.projectsUrl), {});
    const [{ id, expiresAt }] = (await server.listed(alice)).archives;
    assert.equal(expiresAt, null);

    const deleted = await alice.confirmed.fetch(new URL(`archives/${id}`, server.projectsUrl), {
      method: "DELETE"
    });

    assert.equal(deleted.status, 204);
    assert.notEqual((await server.listed(alice)).archives[0].expiresAt, null);
  });

  test("answers 500, logged, while the projects folder cannot be read", async() => {
    const log = recordingLogger();
    await using server = await HostedServer.open({ logger: log.logger });
    await fs.rename(server.folder.join("projects"), server.folder.join("moved"));

    const page = await fetch(server.projectUrl("/"));
    const api = await fetch(server.projectUrl(`${PROJECT_URL_PATH}?token=secret`));
    const upgrade = await requestUpgrade(server.projectUrl(DEFAULT_WEBSOCKET_PATH));

    assert.equal(page.status, 500);
    assert.equal(api.status, 500);
    assert.doesNotMatch(await page.text(), /ENOENT/);
    const [served, answered, ...others] = log.logs;
    assert.partialDeepStrictEqual(served, {
      level: "error",
      message: "project not served",
      fields: { project: "castle" }
    });
    assert.doesNotMatch(await api.text(), /ENOENT/);
    assert.partialDeepStrictEqual(answered, {
      level: "error",
      message: "request failed",
      fields: {
        method: "GET",
        path: `/p/castle${PROJECT_URL_PATH}`
      }
    });
    assert.match(String(answered.fields.err), /ENOENT/);
    assert.deepEqual(others, []);
    assert.equal(upgrade.statusCode, 404);
  });

  test("lets the first account claim a server without projects at the root", async() => {
    await using server = await HostedServer.open({ projects: {} });
    const alice = server.rootVisitor();

    const { account, claimed, projects } = await server.listed();
    assert.deepEqual([account, claimed, projects], [null, false, []]);
    assert.equal(server.studio.accounts.claimed, false);
    assert.equal((await alice.client.register("Alice", "correct horse")).status, "active");
    assert.partialDeepStrictEqual(await server.listed(alice), {
      account: {
        username: "Alice",
        owner: true
      },
      claimed: true
    });
    assert.equal((await sendJson(alice, server.projectsUrl, { slug: "moon" })).status, 201);
    assert.equal(server.studio.accounts.claimed, true);
    assert.deepEqual((await server.studio.projects.statuses()).map(({ slug }) => slug), ["moon"]);
    await assert.rejects(
      server.rootVisitor().client.register("Bob", "correct horse"),
      { code: "server-claimed" }
    );
  });
});
