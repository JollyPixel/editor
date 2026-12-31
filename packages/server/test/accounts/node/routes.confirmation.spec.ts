// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Internal Dependencies
import { GOLEM_TOKENS_URL_PATH } from "#src/golem/api.ts";
import { INVITATIONS_URL_PATH } from "#src/invitations/api.ts";
import {
  PROJECT_URL_PATH,
  projectSettingsReplySchema
} from "#src/project/api.ts";
import { HostedServer } from "../../helpers/HostedServer.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

describe("password confirmation", () => {
  test("is asked for an agent token, an invitation and the access rules", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn();
    const settingsUrl = new URL(`${PROJECT_URL_PATH}settings`, server.url);
    const { access, revision } = projectSettingsReplySchema.parse(
      await (await alice.fetch(settingsUrl)).json()
    );

    assert.ok(access);
    const update = {
      revision,
      sections: {
        access: {
          access: { ...access, listed: !access.listed },
          renamedRoles: {}
        }
      }
    };

    for (const [url, body, method, status] of [
      [new URL(GOLEM_TOKENS_URL_PATH, server.url), {}, "POST", 201],
      [new URL(INVITATIONS_URL_PATH, server.url), { role: "admin" }, "POST", 201],
      [settingsUrl, update, "PUT", 200]
    ] as const) {
      await assertFailure(
        await sendJson(alice, url, body, { method }),
        403,
        "confirmation-required",
        url.pathname
      );
      const confirmed = await sendJson(alice.confirmed, url, body, { method });
      assert.equal(confirmed.status, status, url.pathname);
    }
  });

  test("is not asked for a change the account may not make", async() => {
    await using server = await HostedServer.open();
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");

    await assertFailure(
      await sendJson(bob, server.projectUrl(INVITATIONS_URL_PATH), { role: "member" }),
      403,
      "invitation-refused"
    );
    await assertFailure(
      await bob.fetch(new URL("castle", server.projectsUrl), { method: "DELETE" }),
      403,
      "refused"
    );
    assert.equal((await server.listed(alice)).projects.length, 1);
  });

  test("is asked to delete a project, archived or not, but not to archive it", async() => {
    await using server = await HostedServer.open({ projects: { castle: {}, forest: {} } });
    const alice = await server.signedIn("Alice");
    const { projectsUrl } = server;
    const forest = new URL("forest", projectsUrl);
    const deletion = { method: "DELETE" };

    await assertFailure(await alice.fetch(forest, deletion), 403, "confirmation-required");
    const archived = await sendJson(alice, new URL("forest/archive", projectsUrl), {});
    assert.equal(archived.status, 204);
    const { archives: [{ id }] } = await server.listed(alice);
    const archive = new URL(`archives/${id}`, projectsUrl);
    await assertFailure(await alice.fetch(archive, deletion), 403, "confirmation-required");
    assert.equal((await server.listed(alice)).archives[0].expiresAt, null);
  });

  test("is not asked to remove a project from a list, which keeps its folder", async() => {
    await using server = await HostedServer.open({ hosting: "list" });
    const alice = await server.signedIn("Alice");

    const removed = await alice.fetch(new URL("castle", server.projectsUrl), { method: "DELETE" });

    assert.equal(removed.status, 204);
    assert.deepEqual((await server.listed(alice)).projects, []);
    await fs.access(server.folder.join("projects", "castle"));
  });

  test("needs a session and the right password, in a project and at the root", async() => {
    await using server = await HostedServer.open();
    const alice = await server.signedIn("Alice");
    const visitor = server.rootVisitor();

    await assertFailure(
      await sendJson(visitor, new URL("confirm", visitor.client.url), { password: "x" }),
      401,
      "unauthenticated"
    );
    await visitor.client.login("Alice", "correct horse");
    for (const { client } of [alice, visitor]) {
      await assert.rejects(client.confirm("wrong horse"), { code: "invalid-credentials" });
      assert.match(await client.confirm("correct horse"), /^[\w-]{43}$/);
    }
  });
});
