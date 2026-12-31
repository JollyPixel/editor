// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GOLEM_TOKENS_URL_PATH,
  agentTokenReplySchema,
  agentTokensReplySchema,
  type AgentTokensReply
} from "#src/golem/api.ts";
import type {
  Browser,
  ServedBackend
} from "#src/testing.ts";
import { AVATAR_PNG } from "../../helpers/avatarPng.ts";
import {
  assertFailure,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";
import { StudioClients } from "../../helpers/StudioClients.ts";

function tokensUrl(
  server: ServedBackend,
  path = ""
): URL {
  return new URL(GOLEM_TOKENS_URL_PATH + path, server.url);
}

async function listed(
  server: ServedBackend,
  browser: Browser
): Promise<AgentTokensReply["tokens"]> {
  const response = await browser.fetch(tokensUrl(server));

  return agentTokensReplySchema.parse(await response.json()).tokens;
}

describe("golem token routes", () => {
  test("create, list, disconnect and revoke the tokens of the signed-in account only", async() => {
    await using server = await serveBackend();
    using clients = new StudioClients(server);
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");

    const { token, value } = await clients.token(alice, "Builder");
    assert.equal(token.name, "Builder");
    assert.equal(value.length, 43);
    assert.equal((await sendJson(bob.confirmed, tokensUrl(server), {})).status, 201);

    const aliceTokens = await listed(server, alice);
    assert.deepEqual(aliceTokens, [token]);
    assert.ok(!JSON.stringify(aliceTokens).includes(value));
    assert.equal((await listed(server, bob)).length, 1);

    for (const [method, path, left] of [
      ["POST", `${token.id}/disconnect`, [token]],
      ["DELETE", token.id, []]
    ] as const) {
      const url = tokensUrl(server, path);

      await assertFailure(await bob.fetch(url, { method }), 404, "agent-token-not-found");
      assert.equal((await alice.fetch(url, { method })).status, 204);
      assert.deepEqual(await listed(server, alice), left);
    }
  });

  test("replace the avatar of a token of the signed-in account only and serve it", async() => {
    await using server = await serveBackend();
    using clients = new StudioClients(server);
    const alice = await server.signedIn("Alice");
    const bob = await server.signedIn("Bob");
    const { token } = await clients.token(alice);
    const url = tokensUrl(server, `${token.id}/avatar`);
    const upload = {
      method: "PUT",
      headers: {
        "content-type": "image/png"
      },
      body: AVATAR_PNG
    };

    await assertFailure(await bob.fetch(url, upload), 404, "agent-token-not-found");
    await assertFailure(
      await alice.fetch(url, {
        ...upload,
        body: "not an image"
      }),
      422,
      "invalid-avatar"
    );

    const replaced = await alice.fetch(url, upload);
    assert.equal(replaced.status, 200);
    const { avatar = "" } = agentTokenReplySchema.parse(await replaced.json()).token;
    assert.match(
      avatar,
      new RegExp(`^/api/accounts/agents/${token.id}/avatar\\?v=[0-9a-f]{16}$`)
    );
    assert.deepEqual(await listed(server, alice), [{
      ...token,
      avatar
    }]);

    const served = await fetch(new URL(avatar, server.url));
    assert.equal(served.status, 200);
    assert.equal(served.headers.get("content-type"), "image/webp");
    assert.equal(served.headers.get("cache-control"), "public, max-age=31536000, immutable");
    const missing = await fetch(new URL("agents/unknown/avatar", server.accountsUrl));
    await assertFailure(missing, 404, "not-found");
  });

  test("refuse a visitor without a session and a name out of bounds", async() => {
    await using server = await serveBackend();
    const alice = await server.signedIn("Alice");

    await assertFailure(await fetch(tokensUrl(server)), 401, "unauthenticated");
    await assertFailure(
      await sendJson(alice, tokensUrl(server), { name: "x".repeat(33) }),
      400,
      "invalid-request"
    );
    assert.deepEqual(await listed(server, alice), []);
  });
});
