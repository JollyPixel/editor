// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { InvalidPasswordError } from "@jolly-pixel/accounts";
import { Accounts } from "@jolly-pixel/accounts/node";

// Import Internal Dependencies
import { LocalOwner } from "../../src/server/LocalOwner.ts";

// CONSTANTS
const kPassword = "correct horse battery staple";

function cookieHeader(
  sessionCookie: string | null
): { cookie: string; } {
  assert.ok(sessionCookie !== null);

  return {
    cookie: sessionCookie.split(";")[0]
  };
}

describe("LocalOwner", () => {
  it("has no session until it creates the owner, then signs the owner in on each start", async() => {
    using accounts = await Accounts.open({});
    const owner = new LocalOwner(accounts);

    const before = owner.sessionCookie();
    const created = await owner.create("Alice", kPassword);

    assert.equal(before, null);
    assert.equal(accounts.signedIn(cookieHeader(created))?.username, "Alice");
    assert.equal(accounts.signedIn(cookieHeader(owner.sessionCookie()))?.owner, true);
  });

  it("refuses a password shorter than the studio accepts", async() => {
    using accounts = await Accounts.open({});

    await assert.rejects(
      new LocalOwner(accounts).create("Alice", "short"),
      InvalidPasswordError
    );
    assert.equal(accounts.owner(), null);
  });
});
