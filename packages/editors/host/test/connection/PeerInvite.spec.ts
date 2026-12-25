// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PeerInvite } from "#src/connection/PeerInvite.ts";

describe("PeerInvite", () => {
  test("survives a round trip through the page fragment", () => {
    const invite = new PeerInvite(crypto.randomUUID(), "aZ_09-token");

    const url = invite.toUrl("http://localhost/map/?offline&target=map#old");

    assert.equal(url.search, "?offline&target=map");
    assert.deepEqual(PeerInvite.fromHash(url.hash), invite);
  });

  test("reads no invite from a malformed fragment", () => {
    for (const hash of [
      "",
      "#target=map",
      "#peer=host",
      "#peer=host.token.extra",
      "#peer=.token",
      "#peer=host.to%20ken",
      `#peer=host.${"x".repeat(129)}`
    ]) {
      assert.equal(PeerInvite.fromHash(hash), undefined, hash);
    }
    assert.throws(() => new PeerInvite("host", "to ken"), RangeError);
  });
});
