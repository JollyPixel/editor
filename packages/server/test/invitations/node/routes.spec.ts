// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AccountsClient
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  INVITATIONS_URL_PATH,
  createdInvitationReplySchema,
  invitationsReplySchema,
  type CreatedInvitationReply
} from "#src/invitations/api.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import {
  serveBackend,
  type SignedInBrowser,
  type TestBackend
} from "../../helpers/serverBackend.ts";

async function invite(
  server: TestBackend,
  owner: SignedInBrowser
): Promise<CreatedInvitationReply> {
  const response = await sendJson(owner.confirmed, new URL(INVITATIONS_URL_PATH, server.url), {
    role: "member",
    email: null
  });
  assert.equal(response.status, 201);

  return createdInvitationReplySchema.parse(await response.json());
}

function invitedClient(
  server: TestBackend,
  { token }: CreatedInvitationReply
): AccountsClient {
  return new AccountsClient({
    url: server.accountsUrl,
    fetch: server.browser().fetch,
    invitation: token
  });
}

describe("invitation routes", () => {
  test("let only an admin create, list and revoke invitations", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const url = new URL(INVITATIONS_URL_PATH, server.url);

    const { invitation, token } = await invite(server, alice);
    const listed = await (await alice.fetch(url)).text();

    assert.deepEqual(invitationsReplySchema.parse(JSON.parse(listed)).invitations, [invitation]);
    assert.ok(!listed.includes(token));

    const invitationUrl = new URL(invitation.id, url);
    const revocation = {
      method: "DELETE"
    };
    for (const response of [
      await sendJson(bob, url, { role: "member" }),
      await bob.fetch(url),
      await bob.fetch(invitationUrl, revocation)
    ]) {
      await assertFailure(response, 403, "invitation-refused");
    }
    assert.equal((await alice.fetch(invitationUrl, revocation)).status, 204);
    await assertFailure(
      await alice.fetch(invitationUrl, revocation),
      404,
      "invitation-not-found"
    );
  });

  test("register an account in an invite-only project, the link used once", async() => {
    await using server = await serveBackend({ join: "invite" });
    const invitation = await invite(server, await server.signedIn("Alice"));

    const carol = await invitedClient(server, invitation).register("Carol", "correct horse");

    assert.ok(carol.status === "active");
    assert.equal(carol.account.role, "member");
    await assert.rejects(invitedClient(server, invitation).register("Dave", "correct horse"), {
      status: 404,
      code: "invitation-not-found"
    });
  });

  test("approve a pending account that signs in with the link", async() => {
    await using server = await serveBackend({ join: "request" });
    const invitation = await invite(server, await server.signedIn("Alice"));
    const bob = await server.browser().client.register("Bob", "correct horse");
    assert.equal(bob.status, "pending");

    const approved = await invitedClient(server, invitation).login("Bob", "correct horse");

    assert.equal(approved.role, "member");
  });
});
