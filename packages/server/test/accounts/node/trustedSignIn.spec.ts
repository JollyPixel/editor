// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ADMIN_ROLE,
  type JoinMode
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type { ServedBackend } from "#src/testing.ts";
import type { TrustedSignInReply } from "#src/accounts/api.ts";
import {
  INVITATIONS_URL_PATH,
  createdInvitationReplySchema
} from "#src/invitations/api.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kSecret = "s".repeat(32);
const kOwner = "Alice";

interface TrustedServer extends ServedBackend {
  signIn(body: unknown, headers?: Record<string, string>): Promise<Response>;
  invite(role: string, email?: string): Promise<string>;
}

async function trustedServer(
  join: JoinMode = "open",
  options: { claimed?: boolean; trustProxy?: boolean; } = {}
): Promise<TrustedServer> {
  const server = await serveBackend({
    join,
    trustedSignInSecret: kSecret,
    trustProxy: options.trustProxy
  });
  const owner = server.browser();
  if (options.claimed ?? true) {
    await owner.client.register(kOwner, "correct horse");
  }

  return Object.assign(server, {
    signIn: (body: unknown, headers: Record<string, string> = {}) => fetch(
      new URL("trusted", server.accountsUrl),
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${kSecret}`,
          "content-type": "application/json",
          ...headers
        },
        body: JSON.stringify(body)
      }
    ),
    invite: async(role: string, email?: string) => {
      const response = await owner.fetch(new URL(INVITATIONS_URL_PATH, server.url), {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ role, email })
      });
      assert.equal(response.status, 201);

      return createdInvitationReplySchema.parse(await response.json()).token;
    }
  });
}

async function me(
  server: ServedBackend,
  response: Response
): Promise<Response> {
  return fetch(new URL("me", server.accountsUrl), {
    headers: {
      cookie: (response.headers.get("set-cookie") ?? "").split(";")[0]
    }
  });
}

describe("trusted sign-in", () => {
  test("does not exist without a secret", async() => {
    await using server = await serveBackend();
    await server.browser().client.register(kOwner, "correct horse");

    const response = await fetch(new URL("trusted", server.accountsUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${kSecret}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ username: "Bob", create: true })
    });

    assert.equal(response.status, 404);
  });

  test("refuses a missing or wrong secret", async() => {
    await using server = await trustedServer();

    for (const authorization of ["", `Bearer ${"x".repeat(32)}`, kSecret]) {
      const response = await server.signIn(
        { username: "Bob", create: true },
        { authorization }
      );

      assert.equal(response.status, 401);
      assert.equal((await response.json()).code, "unauthenticated");
    }
  });

  test("creates an account, joins an open project and opens its session", async() => {
    await using server = await trustedServer("open");

    const response = await server.signIn({ username: "Bob", create: true });
    const reply = await response.json() as TrustedSignInReply;

    assert.equal(response.status, 201);
    assert.deepEqual(
      [reply.status, reply.created, reply.account.username, "role" in reply.account && reply.account.role],
      ["active", true, "Bob", "member"]
    );
    assert.match(
      response.headers.get("set-cookie") ?? "",
      /^jolly_session_[\da-f]{12}=[\w-]{43}; Max-Age=\d+; Path=\/; HttpOnly; SameSite=Strict$/
    );
    const signedIn = await me(server, response);
    assert.equal(signedIn.status, 200);
    assert.equal((await signedIn.json()).account.username, "Bob");
  });

  test("signs an existing account in again, without creating it", async() => {
    await using server = await trustedServer("open");
    await server.signIn({ username: "Bob", create: true });

    const response = await server.signIn({ username: "bob" });
    const reply = await response.json() as TrustedSignInReply;

    assert.equal(response.status, 200);
    assert.deepEqual([reply.created, reply.account.username], [false, "Bob"]);
  });

  test("refuses to create an account whose name is taken, in any case", async() => {
    await using server = await trustedServer("open");
    await server.signIn({ username: "Bob", create: true });

    for (const username of ["bob", kOwner]) {
      const response = await server.signIn({ username, create: true });

      assert.equal(response.status, 409);
      assert.equal((await response.json()).code, "username-taken");
      assert.equal(response.headers.get("set-cookie"), null);
    }
  });

  test("answers 404 for an unknown account unless asked to create it", async() => {
    await using server = await trustedServer("open");

    const response = await server.signIn({ username: "Bob" });

    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, "not-found");
  });

  test("leaves a request-only project's new member pending, session opened", async() => {
    await using server = await trustedServer("request");

    const response = await server.signIn({ username: "Bob", create: true });
    const reply = await response.json() as TrustedSignInReply;

    assert.equal(response.status, 202);
    assert.deepEqual([reply.status, reply.created], ["pending", true]);
    const signedIn = await me(server, response);
    assert.equal(signedIn.status, 403);
    assert.equal((await signedIn.json()).code, "account-pending");
  });

  test("refuses an invite-only project without an invitation, creating nothing", async() => {
    await using server = await trustedServer("invite");

    const refused = await server.signIn({ username: "Bob", create: true });

    assert.equal(refused.status, 403);
    assert.equal((await refused.json()).code, "invitation-required");
    assert.equal((await server.signIn({ username: "Bob" })).status, 404);
  });

  test("applies an invitation's role in an invite-only project, once", async() => {
    await using server = await trustedServer("invite");
    const token = await server.invite("spectator");

    const response = await server.signIn({
      username: "Bob",
      create: true,
      invitation: { token }
    });
    const reply = await response.json() as TrustedSignInReply;

    assert.equal(response.status, 201);
    assert.deepEqual(
      [reply.status, "role" in reply.account && reply.account.role],
      ["active", "spectator"]
    );
    assert.equal((await me(server, response)).status, 200);
    const spent = await server.signIn({ username: "Carol", create: true, invitation: { token } });
    assert.equal(spent.status, 404);
    assert.equal((await spent.json()).code, "invitation-not-found");
    assert.equal((await server.signIn({ username: "Carol" })).status, 404);
  });

  test("approves a pending request with the invitation's role", async() => {
    await using server = await trustedServer("request");
    await server.signIn({ username: "Bob", create: true });

    const response = await server.signIn({
      username: "Bob",
      invitation: { token: await server.invite("member") }
    });
    const reply = await response.json() as TrustedSignInReply;

    assert.equal(response.status, 200);
    assert.deepEqual(
      [reply.status, "role" in reply.account && reply.account.role],
      ["active", "member"]
    );
  });

  test("lets an email-bound invitation through only with its verified address", async() => {
    await using server = await trustedServer("invite");
    const token = await server.invite("member", "carol@example.org");

    for (const emails of [undefined, ["dave@example.org"]]) {
      const refused = await server.signIn({ username: "Carol", create: true, invitation: { token, emails } });

      assert.equal(refused.status, 403);
      assert.equal((await refused.json()).code, "invitation-refused");
    }
    assert.equal((await server.signIn({ username: "Carol" })).status, 404);

    const response = await server.signIn({
      username: "Carol",
      create: true,
      invitation: { token, emails: ["Carol@Example.org"] }
    });
    assert.equal(response.status, 201);
  });

  test("never signs in an account that has a password, the owner's included", async() => {
    await using server = await trustedServer("open");
    await server.browser().client.register("Bob", "correct horse");

    for (const username of [kOwner.toUpperCase(), "Bob"]) {
      const response = await server.signIn({ username });

      assert.equal(response.status, 403, username);
      assert.equal((await response.json()).code, "refused");
      assert.equal(response.headers.get("set-cookie"), null);
    }
  });

  test("refuses to create the first account of an unclaimed server", async() => {
    await using server = await trustedServer("open", { claimed: false });

    const response = await server.signIn({ username: "Bob", create: true });

    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "refused");
  });

  test("refuses a field it does not know, such as a role outside an invitation", async() => {
    await using server = await trustedServer("open");

    const response = await server.signIn({ username: "Bob", create: true, role: ADMIN_ROLE });

    assert.equal(response.status, 400);
    assert.equal((await server.signIn({ username: "Bob" })).status, 404);
  });

  test("marks the cookie Secure when the trusted host forwards https", async() => {
    await using server = await trustedServer("open", { trustProxy: true });

    const response = await server.signIn(
      { username: "Bob", create: true },
      { "x-forwarded-proto": "https" }
    );

    assert.match(response.headers.get("set-cookie") ?? "", /; Secure(;|$)/);
  });
});
