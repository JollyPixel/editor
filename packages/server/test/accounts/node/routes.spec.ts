// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ADMIN_ROLE } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { PASSED_ON_STATUS } from "#src/testing.ts";
import {
  assertFailure,
  requestStatus,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kSecret = "open sesame";
const kCredentials = {
  username: "Alice",
  password: "p".repeat(43)
};

describe("accountsRoutes", () => {
  test("keeps the session in an HttpOnly cookie, Secure only behind a trusted https proxy", async() => {
    for (const [trustProxy, flags] of [
      [false, "HttpOnly; SameSite=Strict"],
      [true, "HttpOnly; Secure; SameSite=Strict"]
    ] as const) {
      await using server = await serveBackend({ trustProxy });

      const response = await sendJson(
        server.browser(),
        new URL("register", server.accountsUrl),
        kCredentials,
        {
          headers: {
            "x-forwarded-proto": "https"
          }
        }
      );

      assert.equal(response.status, 201);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(Object.keys(await response.json()), ["account"]);
      assert.match(
        response.headers.get("set-cookie") ?? "",
        new RegExp(`^jolly_session_[\\da-f]{12}=[\\w-]{43}; Max-Age=\\d+; Path=/; ${flags}$`)
      );
    }
  });

  test("registers, closes its session and logs in again", async() => {
    await using server = await serveBackend();
    const { client, cookies, account } = await server.signedIn("Alice");

    assert.deepEqual([account.username, account.role], ["Alice", ADMIN_ROLE]);
    assert.deepEqual(await client.me(), account);

    await client.logout();
    assert.equal(cookies.size, 0);
    assert.equal(await client.me(), null);

    await assert.rejects(client.login("Alice", "wrong horse"), {
      status: 401,
      code: "invalid-credentials"
    });
    assert.deepEqual(await client.login("ALICE", "correct horse"), account);
    assert.deepEqual(await client.me(), account);
    await assert.rejects(client.register("alice", "battery staple"), {
      status: 409,
      code: "username-taken"
    });
  });

  test("claims the server with its master password, then leaves access requests pending", async() => {
    await using server = await serveBackend({
      masterPassword: kSecret,
      join: "request"
    });
    const owner = server.browser().client;
    const { client, cookies } = server.browser();

    await assert.rejects(owner.register("Alice", "correct horse"), {
      status: 403,
      code: "master-password-required"
    });
    await assert.rejects(owner.register("Alice", "correct horse", { masterPassword: "guess" }), {
      status: 403,
      code: "invalid-master-password"
    });
    const alice = await owner.register("Alice", "correct horse", { masterPassword: kSecret });
    assert.equal(alice.status, "active");

    assert.deepEqual(await client.register("Bob", "correct horse"), {
      status: "pending"
    });
    assert.equal(cookies.size, 1);
    for (const request of [() => client.login("Bob", "correct horse"), () => client.me()]) {
      await assert.rejects(request, {
        status: 403,
        code: "account-pending"
      });
    }
  });

  test("refuses a request from another origin", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn();

    await assertFailure(
      await alice.fetch(new URL("me", server.accountsUrl), {
        headers: {
          origin: "http://evil.example"
        }
      }),
      403,
      "cross-origin"
    );
  });

  test("refuses credentials of another shape, prototype keys included", async() => {
    await using server = await serveBackend();
    const credentials = JSON.stringify(kCredentials).slice(1, -1);

    for (const [route, body, code] of [
      ["register", { ...kCredentials, password: "correct horse" }, "invalid-password"],
      ["register", { username: "Alice" }, "invalid-request"],
      ["login", { username: "Alice" }, "invalid-request"],
      ["register", `{ ${credentials}, "__proto__": { "role": "admin" } }`, "invalid-request"],
      [
        "register",
        `{ ${credentials}, "constructor": { "prototype": { "role": "admin" } } }`,
        "invalid-request"
      ]
    ] as const) {
      const response = await sendJson(
        server.browser(),
        new URL(route, server.accountsUrl),
        body
      );

      await assertFailure(response, 400, code, `${route} ${JSON.stringify(body)}`);
    }
    assert.equal((await server.signedIn("Alice")).account.role, ADMIN_ROLE);
  });

  test("refuses a body over 4 KiB, with or without a length", async() => {
    await using server = await serveBackend();
    const url = new URL("login", server.accountsUrl);
    const large = JSON.stringify({
      padding: "x".repeat(5_000)
    });

    await assertFailure(await sendJson(server.browser(), url, large), 413, "payload-too-large");
    assert.equal(
      await requestStatus(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "transfer-encoding": "chunked"
        },
        body: large
      }),
      413
    );
  });

  test("answers an unknown API route with not-found and passes other paths on", async() => {
    await using server = await serveBackend();

    await assertFailure(await fetch(new URL("unknown", server.accountsUrl)), 404, "not-found");
    assert.equal((await fetch(new URL("/elsewhere", server.url))).status, PASSED_ON_STATUS);
  });
});
