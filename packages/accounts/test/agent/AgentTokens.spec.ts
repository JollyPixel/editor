// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  confirmed,
  neverAsked,
  RealmHarness
} from "../helpers/RealmHarness.ts";
import { solidPng } from "../helpers/solidPng.ts";
import { AgentTokenNotFoundError } from "#src/agent/errors/AgentTokenNotFoundError.ts";
import { AgentTokenRefusedError } from "#src/agent/errors/AgentTokenRefusedError.ts";
import {
  InvalidAvatarError,
  isAgentProfile
} from "#src/index.ts";
import { SecretToken } from "#src/auth/SecretToken.ts";

function createTokens(
  h: RealmHarness
) {
  const [alice, bob] = h.ids;
  const tokens = h.realm.agentTokens;
  const live = tokens.create({ ownerId: alice }, confirmed);
  const revoked = tokens.create({
    ownerId: alice,
    name: "  Builder "
  }, confirmed);
  tokens.revoke(alice, revoked.token.id);

  return {
    tokens,
    alice,
    bob,
    live,
    revoked,
    unowned: [
      [bob, live.token.id],
      [alice, revoked.token.id],
      [alice, "unknown"]
    ]
  };
}

describe("AgentTokens", () => {
  test("finds a live token by its value, any token by its subject, and lists those of an owner", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const { tokens, alice, bob, live, revoked } = createTokens(h);
    const second = tokens.create({ ownerId: alice }, confirmed).token;

    assert.deepEqual([live.token.name, revoked.token.name], ["Golem", "Builder"]);
    assert.deepEqual(tokens.find(live.value), live.token);
    for (const value of [revoked.value, SecretToken.mint().value, "not a token"]) {
      assert.equal(tokens.find(value), null);
    }
    assert.deepEqual(tokens.bySubject(`agent:${revoked.token.id}`), revoked.token);
    assert.equal(tokens.bySubject("agent:unknown"), null);
    assert.equal(tokens.bySubject(live.token.id), null);
    assert.deepEqual(tokens.ownedBy(alice), [live.token, second]);
    assert.deepEqual(tokens.ownedBy(bob), []);
    assert.equal(isAgentProfile({ via: "golem" }), true);
    assert.equal(isAgentProfile({ via: "link" }), false);
    assert.deepEqual(h.activity.slice(1, 3), [
      {
        type: "agent-token-created",
        actorId: alice,
        tokenId: revoked.token.id,
        name: "Builder"
      },
      {
        type: "agent-token-revoked",
        actorId: alice,
        tokenId: revoked.token.id,
        name: "Builder"
      }
    ]);
  });

  test("revokes, disconnects and portrays only a live token of its owner", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const { tokens, alice, live, revoked, unowned } = createTokens(h);
    const { token, value } = live;
    const disconnected: string[] = [];
    h.realm.watchDisconnections((subject) => disconnected.push(subject));
    const image = await solidPng();

    for (const [ownerId, tokenId] of unowned) {
      assert.throws(() => tokens.revoke(ownerId, tokenId), AgentTokenNotFoundError);
      assert.throws(() => tokens.disconnect(ownerId, tokenId), AgentTokenNotFoundError);
      await assert.rejects(tokens.replaceAvatar(ownerId, tokenId, image), AgentTokenNotFoundError);
    }
    assert.equal(h.database.agentAvatars.find(revoked.token.id), null);
    assert.deepEqual(disconnected, []);

    assert.deepEqual(tokens.disconnect(alice, token.id), token);
    assert.deepEqual(disconnected, [`agent:${token.id}`]);
    assert.deepEqual(tokens.find(value), token);

    assert.deepEqual(tokens.revoke(alice, token.id), token);
    assert.equal(tokens.find(value), null);
    assert.deepEqual(h.revoked, [`agent:${revoked.token.id}`, `agent:${token.id}`]);
  });

  test("points a token at its replaced avatar", async() => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const { tokens, alice, live } = createTokens(h);
    const { token, value } = live;

    await assert.rejects(
      tokens.replaceAvatar(alice, token.id, new Uint8Array([1, 2, 3])),
      InvalidAvatarError
    );
    const replaced = await tokens.replaceAvatar(alice, token.id, await solidPng());

    assert.deepEqual(replaced, {
      ...token,
      avatar: `/api/accounts/agents/${token.id}/avatar?v=${h.database.agentAvatars.find(token.id)?.hash}`
    });
    assert.deepEqual(tokens.ownedBy(alice), [replaced]);
    assert.deepEqual(tokens.find(value), replaced);
  });

  test("refuses an empty or long name, and an owner that is not a member", () => {
    using h = new RealmHarness(["Alice", "Bob"]);
    const { tokens, alice } = createTokens(h);

    for (const creation of [
      { ownerId: alice, name: " " },
      { ownerId: alice, name: "x".repeat(33) },
      { ownerId: "nobody" }
    ]) {
      assert.throws(() => tokens.create(creation, neverAsked), AgentTokenRefusedError);
    }
    assert.equal(tokens.ownedBy(alice).length, 1);
  });
});
