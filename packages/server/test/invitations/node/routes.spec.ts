// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AccountsClient } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type {
  Browser,
  ServedBackend
} from "#src/testing.ts";
import {
  INVITATIONS_URL_PATH,
  createdInvitationReplySchema,
  invitationsReplySchema,
  type CreatedInvitationReply
} from "#src/invitations/api.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kPassword = "correct horse";

function invitationsUrl(
  server: ServedBackend,
  path = ""
): URL {
  return new URL(INVITATIONS_URL_PATH + path, server.url);
}

function createInvitation(
  server: ServedBackend,
  browser: Browser,
  body: unknown
): Promise<Response> {
  return browser.fetch(invitationsUrl(server), {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
}

async function created(
  response: Response
): Promise<CreatedInvitationReply> {
  assert.equal(response.status, 201);

  return createdInvitationReplySchema.parse(await response.json());
}

function invitedClient(
  server: ServedBackend,
  token: string
): AccountsClient {
  const browser = server.browser();

  return new AccountsClient({
    url: server.accountsUrl,
    fetch: browser.fetch,
    invitation: token
  });
}

describe("invitation routes", () => {
  test("let only an admin create, list and revoke invitations", async() => {
    await using server = await serveBackend({ join: "open" });
    const [alice, bob] = [server.browser(), server.browser()];
    await alice.client.register("Alice", kPassword);
    await bob.client.register("Bob", kPassword);

    const { invitation, token } = await created(
      await createInvitation(server, alice, { role: "member", email: null })
    );
    const listed = await alice.fetch(invitationsUrl(server));
    const reply = await listed.text();

    assert.deepEqual(invitationsReplySchema.parse(JSON.parse(reply)).invitations, [invitation]);
    assert.ok(!reply.includes(token));
    for (const response of [
      await createInvitation(server, bob, { role: "member" }),
      await bob.fetch(invitationsUrl(server)),
      await bob.fetch(invitationsUrl(server, invitation.id), { method: "DELETE" })
    ]) {
      assert.equal(response.status, 403);
      assert.equal((await response.json()).code, "invitation-refused");
    }

    const revoked = await alice.fetch(invitationsUrl(server, invitation.id), { method: "DELETE" });
    assert.equal(revoked.status, 204);
    const again = await alice.fetch(invitationsUrl(server, invitation.id), { method: "DELETE" });
    assert.equal(again.status, 404);
    assert.equal((await again.json()).code, "invitation-not-found");
  });

  test("register an account in an invite-only project, the link used once", async() => {
    await using server = await serveBackend({ join: "invite" });
    const alice = server.browser();
    await alice.client.register("Alice", kPassword);
    const { token } = await created(
      await createInvitation(server, alice, { role: "member" })
    );

    const carol = await invitedClient(server, token).register("Carol", kPassword);

    assert.ok(carol.status === "active");
    assert.equal(carol.account.role, "member");
    await assert.rejects(
      invitedClient(server, token).register("Dave", kPassword),
      { status: 404, code: "invitation-not-found" }
    );
  });

  test("approve a pending account that signs in with the link", async() => {
    await using server = await serveBackend({ join: "request" });
    const alice = server.browser();
    await alice.client.register("Alice", kPassword);
    assert.equal((await server.browser().client.register("Bob", kPassword)).status, "pending");
    const { token } = await created(
      await createInvitation(server, alice, { role: "member" })
    );

    const bob = await invitedClient(server, token).login("Bob", kPassword);

    assert.equal(bob.role, "member");
  });
});
