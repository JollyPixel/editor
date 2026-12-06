// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GitHubProvider,
  NextPath,
  PendingSignIns,
  createAuthorizationRequest,
  type ProviderStage
} from "../../src/index.ts";

// CONSTANTS
const kGitHub = new GitHubProvider({
  clientId: "id",
  clientSecret: "secret",
  redirectUri: "http://studio.test/_gate/github/callback"
});

function providerStage(): ProviderStage {
  return {
    stage: "provider",
    provider: kGitHub,
    request: createAuthorizationRequest(),
    destination: NextPath.HOME
  };
}

describe("PendingSignIns", () => {
  test("hands a sign-in back by its ticket and stage until it is closed", () => {
    const pending = new PendingSignIns({ timeout: 1000 });
    const signIn = providerStage();
    const ticket = pending.open(signIn);

    assert.notEqual(ticket, pending.open(providerStage()));
    assert.equal(pending.peek(ticket, "provider"), signIn);
    assert.equal(pending.peek(ticket, "username"), null);
    pending.close(ticket);
    assert.equal(pending.peek(ticket, "provider"), null);
    assert.equal(pending.peek(undefined, "provider"), null);
    assert.equal(pending.peek("forged", "provider"), null);
  });

  test("forgets a sign-in once its timeout has passed", () => {
    let now = 0;
    const pending = new PendingSignIns({
      timeout: 1000,
      clock: () => now
    });
    const ticket = pending.open(providerStage());

    now = 999;
    assert.notEqual(pending.peek(ticket, "provider"), null);
    now = 1000;
    assert.equal(pending.peek(ticket, "provider"), null);
    now = 0;
    assert.equal(pending.peek(ticket, "provider"), null);
  });

  test("drops the oldest sign-in when full", () => {
    const pending = new PendingSignIns({
      timeout: 1000,
      capacity: 2
    });
    const tickets = [
      pending.open(providerStage()),
      pending.open(providerStage()),
      pending.open(providerStage())
    ];

    assert.deepEqual(
      tickets.map((ticket) => pending.peek(ticket, "provider") !== null),
      [false, true, true]
    );
  });
});
