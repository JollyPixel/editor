// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import {
  serveBackend,
  type TestBackend
} from "../../helpers/serverBackend.ts";

// CONSTANTS
const kRetryAfter = /^[1-9]\d*$/;

function login(
  server: TestBackend,
  username: string,
  forwardedFor: string
): Promise<Response> {
  return sendJson(server.browser(), new URL("login", server.accountsUrl), {
    username,
    password: "x".repeat(43)
  }, {
    headers: {
      "x-forwarded-for": forwardedFor
    }
  });
}

describe("accountsRoutes throttle", () => {
  test("answers a throttled login with 429 and Retry-After", async() => {
    await using server = await serveBackend({
      throttle: {
        attempts: 2
      }
    });
    await server.signedIn("Alice");

    for (let attempt = 0; attempt < 2; attempt++) {
      await assertFailure(await login(server, "Alice", "10.0.0.1"), 401, "invalid-credentials");
    }
    const throttled = await login(server, "Alice", "10.0.0.1");

    assert.match(throttled.headers.get("retry-after") ?? "", kRetryAfter);
    await assertFailure(throttled, 429, "throttled");
  });

  test("keys the address throttle on X-Forwarded-For only behind a trusted proxy", async() => {
    for (const [trustProxy, status] of [
      [undefined, 429],
      [["127.0.0.1"], 401]
    ] as const) {
      await using server = await serveBackend({
        throttle: {
          attempts: 1
        },
        trustProxy: trustProxy && [...trustProxy]
      });
      await server.signedIn("Alice");
      await server.signedIn("Bob");

      assert.equal((await login(server, "Alice", "10.0.0.1")).status, 401);
      assert.equal((await login(server, "Bob", "10.0.0.2")).status, status);
    }
  });

  test("caps requests per address before authenticating them", async() => {
    await using server = await serveBackend({
      requestsPerMinute: 2
    });
    const url = new URL("me", server.accountsUrl);

    for (let request = 0; request < 2; request++) {
      await assertFailure(await fetch(url), 401, "unauthenticated");
    }
    const capped = await fetch(url);

    assert.match(capped.headers.get("retry-after") ?? "", kRetryAfter);
    await assertFailure(capped, 429, "throttled");
  });
});
