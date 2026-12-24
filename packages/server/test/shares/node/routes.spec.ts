// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ShareLink } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  SHARES_URL_PATH,
  createdShareReplySchema,
  shareLinksReplySchema
} from "#src/shares/api.ts";
import { ShareLifetime } from "#src/shares/ShareLifetime.ts";
import type { Browser } from "#src/testing.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kDayMs = 24 * 60 * 60 * 1_000;

async function share(
  account: Browser,
  url: URL,
  assetId: string,
  lifetime = "never"
): Promise<ShareLink> {
  const response = await sendJson(account, url, { assetId, lifetime });
  assert.equal(response.status, 201);

  return createdShareReplySchema.parse(await response.json()).link;
}

async function listed(
  account: Browser,
  url: URL
): Promise<ShareLink[]> {
  const response = await account.fetch(url);

  return shareLinksReplySchema.parse(await response.json()).links;
}

describe("sharesRoutes", () => {
  test("creates a link with the chosen lifetime that its creator can copy again", async(t) => {
    await using server = await serveBackend();
    const url = new URL(SHARES_URL_PATH, server.url);
    await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    t.mock.timers.enable({ apis: ["Date"], now: 1_000 });

    const link = await share(bob, url, "map-overworld", "7d");

    assert.equal(link.assetId, "map-overworld");
    assert.equal(link.expiresAt, 1_000 + 7 * kDayMs);
    assert.deepEqual(await listed(bob, url), [link]);
  });

  test("refuses a role without studio.$share, an unknown asset or lifetime and a visitor", async() => {
    await using server = await serveBackend({ defaultRole: "spectator" });
    const url = new URL(SHARES_URL_PATH, server.url);
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const body = {
      assetId: "map-overworld",
      lifetime: "1d"
    };

    for (const [account, change, status, code] of [
      [bob, {}, 403, "refused"],
      [alice, { assetId: "missing" }, 404, "not-found"],
      [alice, { lifetime: "1y" }, 400, "invalid-request"],
      [globalThis, {}, 401, "unauthenticated"]
    ] as const) {
      await assertFailure(await sendJson(account, url, { ...body, ...change }), status, code);
    }
  });

  test("lets a creator see and revoke their own links, and an admin every link", async() => {
    await using server = await serveBackend();
    const url = new URL(SHARES_URL_PATH, server.url);
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const carol = await server.signedIn("Carol");
    const bobs = await share(bob, url, "map-overworld");
    const carols = await share(carol, url, "model-default");

    assert.deepEqual(await listed(bob, url), [bobs]);
    assert.deepEqual(await listed(alice, url), [bobs, carols]);
    for (const [account, { id }, status] of [
      [carol, bobs, 403],
      [bob, bobs, 204],
      [alice, carols, 204],
      [alice, carols, 404]
    ] as const) {
      const response = await account.fetch(new URL(id, url), { method: "DELETE" });

      assert.equal(response.status, status);
    }
  });
});

describe("ShareLifetime", () => {
  test("names each lifetime and when it ends", () => {
    assert.deepEqual(
      ShareLifetime.all().map((lifetime) => [lifetime.name, lifetime.label, lifetime.expiresAt(1)]),
      [
        ["1d", "1 day", 1 + kDayMs],
        ["7d", "7 days", 1 + 7 * kDayMs],
        ["30d", "30 days", 1 + 30 * kDayMs],
        ["never", "Never expires", null]
      ]
    );
  });
});
