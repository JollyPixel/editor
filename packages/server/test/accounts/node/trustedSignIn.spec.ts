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
import { INVITATIONS_URL_PATH } from "#src/invitations/api.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import {
  serveBackend,
  type SignedInBrowser,
  type TestBackend
} from "../../helpers/serverBackend.ts";

// CONSTANTS
const kSecret = "s".repeat(32);
const kNewBob = {
  username: "Bob",
  create: true
};

function trustedServer(
  join: JoinMode = "open",
  trustProxy = false
): Promise<TestBackend> {
  return serveBackend({
    join,
    trustProxy,
    trustedSignInSecret: kSecret
  });
}

function signIn(
  server: TestBackend,
  body: unknown,
  headers: Record<string, string> = {}
): Promise<Response> {
  return sendJson(server.browser(), new URL("trusted", server.accountsUrl), body, {
    headers: {
      authorization: `Bearer ${kSecret}`,
      ...headers
    }
  });
}

async function invite(
  server: TestBackend,
  owner: SignedInBrowser,
  invitation: { role: string; email?: string; }
): Promise<string> {
  const response = await sendJson(owner.confirmed, new URL(INVITATIONS_URL_PATH, server.url), invitation);
  assert.equal(response.status, 201);

  return (await response.json()).token;
}

function me(
  server: TestBackend,
  signedIn: Response
): Promise<Response> {
  return fetch(new URL("me", server.accountsUrl), {
    headers: {
      cookie: (signedIn.headers.get("set-cookie") ?? "").split(";")[0]
    }
  });
}

describe("trusted sign-in", () => {
  test("exists only with a long enough secret, which every request carries", async() => {
    await assert.rejects(serveBackend({ trustedSignInSecret: "short" }), TypeError);

    await using closed = await serveBackend();
    await closed.signedIn("Alice");
    await assertFailure(await signIn(closed, kNewBob), 404, "not-found");

    await using server = await trustedServer();
    await server.signedIn("Alice");
    for (const authorization of ["", `Bearer ${"x".repeat(32)}`, kSecret]) {
      await assertFailure(
        await signIn(server, kNewBob, { authorization }),
        401,
        "unauthenticated",
        authorization
      );
    }
  });

  test("creates an account in an open project, then signs it in again", async() => {
    await using server = await trustedServer("open", true);
    await server.signedIn("Alice");

    const created = await signIn(server, kNewBob, { "x-forwarded-proto": "https" });

    assert.equal(created.status, 201);
    assert.partialDeepStrictEqual(await created.json(), {
      status: "active",
      created: true,
      account: {
        username: "Bob",
        role: "member"
      }
    });
    assert.match(
      created.headers.get("set-cookie") ?? "",
      /^jolly_session_[\da-f]{12}=[\w-]{43}; Max-Age=\d+; Path=\/; HttpOnly; Secure; SameSite=Strict$/
    );
    assert.equal((await (await me(server, created)).json()).account.username, "Bob");

    const again = await signIn(server, { username: "bob" });

    assert.equal(again.status, 200);
    assert.doesNotMatch(again.headers.get("set-cookie") ?? "Secure", /Secure/);
    assert.partialDeepStrictEqual(await again.json(), {
      created: false,
      account: {
        username: "Bob"
      }
    });
  });

  test("refuses taken names, password accounts, unknown ones and unknown fields", async() => {
    await using server = await trustedServer();
    await assertFailure(await signIn(server, kNewBob), 409, "refused", "unclaimed server");
    await server.signedIn("Alice");
    await server.signedIn("Dave");
    await signIn(server, kNewBob);

    for (const [body, status, code] of [
      [{ username: "bob", create: true }, 409, "username-taken"],
      [{ username: "Alice", create: true }, 409, "username-taken"],
      [{ username: "ALICE" }, 403, "refused"],
      [{ username: "Dave" }, 403, "refused"],
      [{ username: "Carol", create: true, role: ADMIN_ROLE }, 400, "invalid-request"],
      [{ username: "Carol" }, 404, "not-found"]
    ] as const) {
      const response = await signIn(server, body);

      assert.equal(response.headers.get("set-cookie"), null);
      await assertFailure(response, status, code, JSON.stringify(body));
    }
  });

  test("leaves a request-only project's new member pending until an invitation approves it", async() => {
    await using server = await trustedServer("request");
    const owner = await server.signedIn("Alice");

    const requested = await signIn(server, kNewBob);

    assert.equal(requested.status, 202);
    assert.partialDeepStrictEqual(await requested.json(), {
      status: "pending",
      created: true
    });
    await assertFailure(await me(server, requested), 403, "account-pending");

    const approved = await signIn(server, {
      username: "Bob",
      invitation: {
        token: await invite(server, owner, { role: "member" })
      }
    });

    assert.equal(approved.status, 200);
    assert.partialDeepStrictEqual(await approved.json(), {
      status: "active",
      account: {
        role: "member"
      }
    });
  });

  test("creates an account in an invite-only project only from an unspent invitation", async() => {
    await using server = await trustedServer("invite");
    const owner = await server.signedIn("Alice");
    const open = await invite(server, owner, { role: "spectator" });
    const bound = await invite(server, owner, {
      role: "member",
      email: "carol@example.org"
    });

    await assertFailure(await signIn(server, kNewBob), 403, "invitation-required");
    await assertFailure(await signIn(server, { username: "Bob" }), 404, "not-found");

    const joined = await signIn(server, {
      ...kNewBob,
      invitation: {
        token: open
      }
    });
    assert.equal(joined.status, 201);
    assert.partialDeepStrictEqual(await joined.json(), {
      status: "active",
      account: {
        role: "spectator"
      }
    });
    assert.equal((await me(server, joined)).status, 200);

    for (const [invitation, status, code] of [
      [{ token: open }, 404, "invitation-not-found"],
      [{ token: bound }, 403, "invitation-refused"],
      [{ token: bound, emails: ["dave@example.org"] }, 403, "invitation-refused"]
    ] as const) {
      await assertFailure(
        await signIn(server, { username: "Carol", create: true, invitation }),
        status,
        code
      );
      await assertFailure(await signIn(server, { username: "Carol" }), 404, "not-found");
    }
    const verified = await signIn(server, {
      username: "Carol",
      create: true,
      invitation: {
        token: bound,
        emails: ["Carol@Example.org"]
      }
    });
    assert.equal(verified.status, 201);
  });
});
