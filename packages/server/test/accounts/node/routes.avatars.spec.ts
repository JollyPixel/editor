// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AVATAR_MAX_BYTES } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { AVATAR_PNG } from "../../helpers/avatarPng.ts";
import {
  assertFailure,
  requestStatus
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

describe("accountsRoutes avatars", () => {
  test("serves an uploaded avatar, immutable under its hash and revalidated otherwise", async() => {
    await using server = await serveBackend();
    const { client, account: { id } } = await server.signedIn();
    const url = new URL(`${id}/avatar`, server.accountsUrl);
    await assertFailure(await fetch(url), 404, "not-found");

    const account = await client.replaceAvatar(
      new Blob([AVATAR_PNG], { type: "image/png" })
    );
    const avatar = account.avatar ?? "";
    assert.match(avatar, new RegExp(`^/api/accounts/${id}/avatar\\?v=[0-9a-f]{16}$`));
    assert.deepEqual(await client.me(), account);

    const current = await fetch(new URL(avatar, server.url));
    assert.equal(current.status, 200);
    assert.equal(current.headers.get("content-type"), "image/webp");
    assert.equal(current.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(current.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(current.headers.get("x-content-type-options"), "nosniff");
    assert.ok((await current.arrayBuffer()).byteLength > 0);

    const stale = await fetch(new URL("?v=stale", url));
    const etag = stale.headers.get("etag") ?? "";
    assert.equal(stale.status, 200);
    assert.equal(stale.headers.get("cache-control"), "no-cache");
    assert.match(etag, /^"[0-9a-f]{16}"$/);

    const held = await fetch(url, {
      headers: {
        "if-none-match": etag
      }
    });
    assert.equal(held.status, 304);
    assert.equal(held.headers.get("cache-control"), "no-cache");
    assert.equal(await held.text(), "");
  });

  test("refuses an upload without a session, not an image or over the size limit", async() => {
    await using server = await serveBackend();
    const { client, cookies } = await server.signedIn();
    const url = new URL("avatar", server.accountsUrl);
    const [[name, value]] = cookies;
    const oversized = new Uint8Array(AVATAR_MAX_BYTES + 1);

    await assertFailure(
      await fetch(url, {
        method: "PUT",
        body: AVATAR_PNG
      }),
      401,
      "unauthenticated"
    );
    await assert.rejects(client.replaceAvatar(new Blob(["not an image"])), {
      status: 422,
      code: "invalid-avatar"
    });
    assert.equal(
      await requestStatus(url, {
        method: "PUT",
        headers: {
          cookie: `${name}=${value}`,
          "content-length": String(oversized.byteLength)
        },
        body: oversized
      }),
      413
    );
  });
});
